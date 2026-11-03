use std::collections::BTreeMap;

use windows_sys::Win32::Devices::DeviceAndDriverInstallation::{
    CM_Get_Device_IDW, CM_Get_Device_ID_Size, CM_Get_Parent, CM_Locate_DevNodeW, CR_SUCCESS,
};
use winreg::enums::{HKEY_LOCAL_MACHINE, KEY_READ, REG_BINARY};
use winreg::RegKey;

const ENUM_PATH: &str = "SYSTEM\\CurrentControlSet\\Enum";
const PAIRED_DEVICES_PATH: &str =
    "SYSTEM\\CurrentControlSet\\Services\\BTHPORT\\Parameters\\Devices";
const SPP_SERVICE: &str = "{00001101-0000-1000-8000-00805f9b34fb}";
const MAX_NODES: usize = 4096;
const MAX_ANCESTORS: usize = 8;

pub(crate) struct PortMetadata {
    pub label: Option<String>,
    pub bluetooth: bool,
    pub incoming: bool,
}

#[derive(Clone, Debug, Eq, PartialEq)]
enum SppBinding {
    Incoming,
    Remote(String),
}

pub(crate) fn port_metadata() -> BTreeMap<String, PortMetadata> {
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let mut metadata = BTreeMap::new();
    let mut remaining = MAX_NODES;
    for root in ["BTHENUM", "BTHMODEM", "USB", "FTDIBUS", "ACPI"] {
        if let Ok(key) = hklm.open_subkey_with_flags(format!("{ENUM_PATH}\\{root}"), KEY_READ) {
            visit(&hklm, &key, root, 5, &mut remaining, &mut metadata);
        }
    }
    metadata
}

fn visit(
    hklm: &RegKey,
    key: &RegKey,
    instance_id: &str,
    depth: usize,
    remaining: &mut usize,
    metadata: &mut BTreeMap<String, PortMetadata>,
) {
    if depth == 0 || *remaining == 0 {
        return;
    }
    *remaining -= 1;
    if let Ok(parameters) = key.open_subkey_with_flags("Device Parameters", KEY_READ) {
        if let Ok(port) = parameters.get_value::<String, _>("PortName") {
            // Phantom registry nodes can retain a port name after it is reassigned.
            if let Some(device) = present_device(instance_id) {
                metadata.insert(
                    port.to_uppercase(),
                    resolve_metadata(hklm, key, &parameters, instance_id, device),
                );
            }
        }
    }
    for name in key.enum_keys().filter_map(Result::ok) {
        if *remaining == 0 {
            break;
        }
        if let Ok(child) = key.open_subkey_with_flags(&name, KEY_READ) {
            visit(
                hklm,
                &child,
                &format!("{instance_id}\\{name}"),
                depth - 1,
                remaining,
                metadata,
            );
        }
    }
}

fn resolve_metadata(
    hklm: &RegKey,
    key: &RegKey,
    parameters: &RegKey,
    instance_id: &str,
    device: u32,
) -> PortMetadata {
    let own_label = registry_text(key, "FriendlyName");
    let bluetooth = instance_id.starts_with("BTHENUM\\") || instance_id.starts_with("BTHMODEM\\");
    if !bluetooth {
        return PortMetadata {
            label: own_label,
            bluetooth,
            incoming: false,
        };
    }
    let unique_id = parameters.get_value::<String, _>("Bluetooth_UniqueID").ok();
    // SPP devnodes can parent to the local RFCOMM bus, so resolve only the
    // explicitly bound peer rather than borrowing a radio/ancestor label.
    let direct = unique_id.as_deref().and_then(unique_id_binding);
    let instance = instance_binding(instance_id);
    let conflict = direct.is_some() && instance.is_some() && direct != instance;
    let mut binding = if conflict { None } else { direct.or(instance) };
    let mut ancestor_label = None;
    let mut current = device;
    let mut seen = Vec::new();
    for _ in 0..MAX_ANCESTORS {
        let mut parent = 0;
        if unsafe { CM_Get_Parent(&mut parent, current, 0) } != CR_SUCCESS || seen.contains(&parent)
        {
            break;
        }
        seen.push(parent);
        current = parent;
        let Some(id) = device_instance_id(parent) else {
            continue;
        };
        let Some(address) = remote_device_address(&id) else {
            continue;
        };
        if binding.is_none() && !conflict {
            binding = Some(SppBinding::Remote(address.clone()));
        }
        if binding == Some(SppBinding::Remote(address)) {
            if let Ok(ancestor) =
                hklm.open_subkey_with_flags(format!("{ENUM_PATH}\\{id}"), KEY_READ)
            {
                ancestor_label = registry_text(&ancestor, "FriendlyName");
            }
            break;
        }
    }
    let paired_label = match &binding {
        Some(SppBinding::Remote(address)) => cached_peer_name(hklm, address)
            .or(ancestor_label)
            .or_else(|| paired_device_label(hklm, key, address)),
        _ => None,
    };
    let incoming = binding == Some(SppBinding::Incoming);
    let label = paired_label.or(own_label).map(|name| match &binding {
        Some(SppBinding::Incoming) => format!("{name} — incoming SPP"),
        Some(SppBinding::Remote(_)) => format!("{name} — outgoing SPP"),
        None => name,
    });
    PortMetadata {
        label,
        bluetooth,
        incoming,
    }
}

fn present_device(instance_id: &str) -> Option<u32> {
    let mut wide: Vec<u16> = instance_id.encode_utf16().chain(Some(0)).collect();
    let mut device = 0;
    (unsafe { CM_Locate_DevNodeW(&mut device, wide.as_mut_ptr(), 0) } == CR_SUCCESS)
        .then_some(device)
}

fn device_instance_id(device: u32) -> Option<String> {
    let mut length = 0;
    if unsafe { CM_Get_Device_ID_Size(&mut length, device, 0) } != CR_SUCCESS || length > 4096 {
        return None;
    }
    let mut wide = vec![0_u16; length as usize + 1];
    if unsafe { CM_Get_Device_IDW(device, wide.as_mut_ptr(), wide.len() as u32, 0) } != CR_SUCCESS {
        return None;
    }
    String::from_utf16(&wide[..length as usize]).ok()
}

fn unique_id_binding(unique_id: &str) -> Option<SppBinding> {
    let (service, peer) = unique_id.split_once('#')?;
    if !service.eq_ignore_ascii_case(SPP_SERVICE) {
        return None;
    }
    peer_binding(peer)
}

fn instance_binding(instance_id: &str) -> Option<SppBinding> {
    let mut parts = instance_id.split('\\');
    let enumerator = parts.next()?;
    let service = parts.next()?;
    let instance = parts.next()?;
    if !enumerator.eq_ignore_ascii_case("BTHENUM")
        || !service.to_ascii_lowercase().starts_with(SPP_SERVICE)
        || parts.next().is_some()
    {
        return None;
    }
    peer_binding(instance.rsplit('&').next()?)
}

fn peer_binding(peer: &str) -> Option<SppBinding> {
    let (address, channel) = peer.split_once('_')?;
    let address = bluetooth_address(address)?;
    if channel.is_empty()
        || channel.len() > 16
        || !channel.bytes().all(|byte| byte.is_ascii_hexdigit())
    {
        return None;
    }
    Some(if address == "000000000000" {
        SppBinding::Incoming
    } else {
        SppBinding::Remote(address)
    })
}

fn remote_device_address(instance_id: &str) -> Option<String> {
    let mut parts = instance_id.split('\\');
    if !parts.next()?.eq_ignore_ascii_case("BTHENUM") {
        return None;
    }
    let device = parts.next()?.to_ascii_uppercase();
    let address = bluetooth_address(device.strip_prefix("DEV_")?)?;
    (address != "000000000000").then_some(address)
}

fn bluetooth_address(value: &str) -> Option<String> {
    (value.len() == 12 && value.bytes().all(|byte| byte.is_ascii_hexdigit()))
        .then(|| value.to_ascii_lowercase())
}

fn cached_peer_name(hklm: &RegKey, address: &str) -> Option<String> {
    let key = hklm
        .open_subkey_with_flags(format!("{PAIRED_DEVICES_PATH}\\{address}"), KEY_READ)
        .ok()?;
    if let Some(name) = registry_text(&key, "Name") {
        return Some(name);
    }
    let value = key.get_raw_value("Name").ok()?;
    if value.vtype != REG_BINARY || value.bytes.len() > 4096 {
        return None;
    }
    metadata_text(std::str::from_utf8(&value.bytes).ok()?)
}

fn paired_device_label(hklm: &RegKey, port: &RegKey, address: &str) -> Option<String> {
    let root = hklm
        .open_subkey_with_flags(format!("{ENUM_PATH}\\BTHENUM\\DEV_{address}"), KEY_READ)
        .ok()?;
    let container = registry_text(port, "ContainerID");
    for instance in root.enum_keys().filter_map(Result::ok).take(64) {
        let Ok(device) = root.open_subkey_with_flags(instance, KEY_READ) else {
            continue;
        };
        let peer_container = registry_text(&device, "ContainerID");
        if let (Some(port), Some(peer)) = (&container, &peer_container) {
            if !port.eq_ignore_ascii_case(peer) {
                continue;
            }
        }
        if let Some(name) = registry_text(&device, "FriendlyName") {
            return Some(name);
        }
    }
    None
}

fn registry_text(key: &RegKey, name: &str) -> Option<String> {
    metadata_text(&key.get_value::<String, _>(name).ok()?)
}

fn metadata_text(value: &str) -> Option<String> {
    let value = value.trim_end_matches('\0').trim();
    (!value.is_empty() && value.len() <= 4096 && !value.chars().any(char::is_control))
        .then(|| value.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn spp_peer_parsing_never_uses_service_guids_as_bluetooth_identity() {
        let remote = SppBinding::Remote("a1b2c3d4e5f6".into());
        assert_eq!(
            unique_id_binding(&format!("{SPP_SERVICE}#A1B2C3D4E5F6_C00000000")),
            Some(remote.clone()),
        );
        assert_eq!(
            instance_binding(&format!(
                "BTHENUM\\{SPP_SERVICE}_LOCALMFG&1234\\9&ABCD&0&A1B2C3D4E5F6_C00000000"
            )),
            Some(remote),
        );
        assert_eq!(
            unique_id_binding(&format!("{SPP_SERVICE}#000000000000_0000000A")),
            Some(SppBinding::Incoming),
        );
        assert!(unique_id_binding(SPP_SERVICE).is_none());
        assert!(unique_id_binding("{unrelated-service}#A1B2C3D4E5F6_1").is_none());
        assert!(
            instance_binding(&format!("BTHENUM\\{SPP_SERVICE}_LOCALMFG&1234\\unbound")).is_none()
        );
        assert!(unique_id_binding(&format!("{SPP_SERVICE}#not-an-address_1")).is_none());
    }

    #[test]
    fn remote_ancestor_and_metadata_text_are_strict() {
        assert_eq!(
            remote_device_address("BTHENUM\\DEV_A1B2C3D4E5F6\\instance"),
            Some("a1b2c3d4e5f6".into()),
        );
        assert!(remote_device_address("USB\\DEV_A1B2C3D4E5F6\\instance").is_none());
        assert!(remote_device_address("BTHENUM\\DEV_000000000000\\instance").is_none());
        assert_eq!(
            metadata_text("Paired adapter\0\0").as_deref(),
            Some("Paired adapter")
        );
        assert!(metadata_text("Invalid\0interior").is_none());
        assert!(metadata_text("").is_none());
    }
}
