use serialport::SerialPortType;

use crate::{AdapterDescriptor, AdapterTransport, EngineError, ErrorCode};

struct DiscoveredAdapter {
    descriptor: AdapterDescriptor,
    incoming: bool,
}

pub(crate) fn discover() -> Result<Vec<AdapterDescriptor>, EngineError> {
    Ok(discover_candidates()?
        .into_iter()
        .map(|adapter| adapter.descriptor)
        .collect())
}

fn discover_candidates() -> Result<Vec<DiscoveredAdapter>, EngineError> {
    let ports = serialport::available_ports()
        .map_err(|error| EngineError::io("Native serial adapter discovery failed", error))?;
    #[cfg(windows)]
    let labels = crate::windows_discovery::port_metadata();
    let mut adapters = Vec::new();
    for port in ports {
        let (label, transport) = match &port.port_type {
            SerialPortType::BluetoothPort => (None, AdapterTransport::BluetoothSerial),
            SerialPortType::UsbPort(usb) => (
                usb.product.clone().or_else(|| usb.manufacturer.clone()),
                AdapterTransport::UsbSerial,
            ),
            _ => (None, AdapterTransport::Serial),
        };
        #[cfg(windows)]
        let (label, transport, incoming) =
            if let Some(metadata) = labels.get(&port.port_name.to_uppercase()) {
                (
                    metadata.label.clone().or(label),
                    if metadata.bluetooth {
                        AdapterTransport::BluetoothSerial
                    } else {
                        transport
                    },
                    metadata.incoming,
                )
            } else {
                (label, transport, false)
            };
        #[cfg(not(windows))]
        let incoming = false;
        let display_name = label
            .filter(|value| !value.trim().is_empty())
            .map(|value| {
                let upper = value.to_uppercase();
                let normalized_port = port.port_name.to_uppercase();
                if upper.contains(&format!("({normalized_port})"))
                    || upper.contains(&format!("[{normalized_port}]"))
                {
                    value
                } else {
                    format!("{value} ({})", port.port_name)
                }
            })
            .unwrap_or_else(|| port.port_name.clone());
        adapters.push(DiscoveredAdapter {
            descriptor: AdapterDescriptor {
                id: format!("serial:{}", port.port_name),
                preferred: !incoming && display_name.to_lowercase().contains("obdlink"),
                display_name,
                transport,
                port_name: port.port_name,
            },
            incoming,
        });
    }
    adapters.sort_by(|left, right| {
        right
            .descriptor
            .preferred
            .cmp(&left.descriptor.preferred)
            .then_with(|| left.incoming.cmp(&right.incoming))
            .then_with(|| left.descriptor.id.cmp(&right.descriptor.id))
    });
    adapters.dedup_by(|left, right| left.descriptor.id == right.descriptor.id);
    Ok(adapters)
}

pub(crate) fn select(requested: Option<&str>) -> Result<AdapterDescriptor, EngineError> {
    if let Some(id) = requested {
        if let Some(addr) = id.strip_prefix("tcp:") {
            return select_tcp_adapter(id, addr);
        }
    }
    select_candidate(discover_candidates()?, requested)
}

fn select_tcp_adapter(id: &str, addr: &str) -> Result<AdapterDescriptor, EngineError> {
    let colon = addr.rfind(':').ok_or_else(|| {
        EngineError::new(
            ErrorCode::InvalidInput,
            "TCP adapter_id must be 'tcp:host:port' (e.g. tcp:192.168.0.10:35000)",
        )
    })?;
    let host = &addr[..colon];
    let port_str = &addr[colon + 1..];
    if host.is_empty() {
        return Err(EngineError::new(
            ErrorCode::InvalidInput,
            "TCP adapter host must not be empty",
        ));
    }
    let port: u16 = port_str.parse().map_err(|_| {
        EngineError::new(
            ErrorCode::InvalidInput,
            "TCP adapter port must be a valid port number (1–65535)",
        )
    })?;
    if port == 0 {
        return Err(EngineError::new(
            ErrorCode::InvalidInput,
            "TCP adapter port must not be zero",
        ));
    }
    Ok(AdapterDescriptor {
        id: id.into(),
        display_name: format!("TCP ELM ({addr})"),
        transport: AdapterTransport::TcpElm,
        port_name: addr.into(),
        preferred: false,
    })
}

fn select_candidate(
    adapters: Vec<DiscoveredAdapter>,
    requested: Option<&str>,
) -> Result<AdapterDescriptor, EngineError> {
    if let Some(id) = requested {
        if id.is_empty() || id.len() > 256 {
            return Err(EngineError::new(
                ErrorCode::InvalidInput,
                "adapter_id must be a nonempty ID returned by native discovery",
            ));
        }
        return adapters
            .into_iter()
            .find(|item| item.descriptor.id == id)
            .map(|item| item.descriptor)
            .ok_or_else(|| {
                EngineError::new(
                    ErrorCode::Unavailable,
                    "The selected serial adapter is not currently present; rediscover adapters",
                )
            });
    }
    let eligible: Vec<_> = adapters.iter().filter(|item| !item.incoming).collect();
    let candidates: Vec<_> = eligible
        .iter()
        .filter(|item| {
            let label = item.descriptor.display_name.to_lowercase();
            item.descriptor.preferred
                || label.contains("elm327")
                || label.contains("stn")
                || label.contains("obd")
        })
        .collect();
    if let Some(preferred) = candidates.iter().find(|item| item.descriptor.preferred) {
        return Ok(preferred.descriptor.clone());
    }
    if candidates.len() == 1 {
        return Ok(candidates[0].descriptor.clone());
    }
    if eligible.len() == 1 {
        return Ok(eligible[0].descriptor.clone());
    }
    Err(EngineError::new(
        ErrorCode::Unavailable,
        if adapters.is_empty() {
            "No native serial interfaces are present. Pair a serial ELM/STN adapter first."
        } else if eligible.is_empty() {
            "Only local/incoming Bluetooth SPP interfaces are present; pair an outgoing serial adapter."
        } else {
            "Multiple serial interfaces are present; select an adapter_id returned by discovery."
        },
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn adapter(port: &str, incoming: bool, preferred: bool) -> DiscoveredAdapter {
        DiscoveredAdapter {
            descriptor: AdapterDescriptor {
                id: format!("serial:{port}"),
                display_name: "Paired serial adapter".into(),
                transport: AdapterTransport::BluetoothSerial,
                port_name: port.into(),
                preferred,
            },
            incoming,
        }
    }

    #[test]
    fn automatic_selection_excludes_known_local_spp_listeners() {
        let selected = select_candidate(
            vec![
                adapter("local", true, true),
                adapter("remote", false, false),
            ],
            None,
        )
        .unwrap();
        assert_eq!(selected.id, "serial:remote");
        assert!(select_candidate(vec![adapter("local", true, false)], None).is_err());
        assert_eq!(
            select_candidate(vec![adapter("local", true, false)], Some("serial:local"))
                .unwrap()
                .id,
            "serial:local",
        );
    }

    #[test]
    fn tcp_adapter_id_is_validated_and_not_serialized() {
        let desc = select(Some("tcp:192.168.1.10:35000")).unwrap();
        assert_eq!(desc.id, "tcp:192.168.1.10:35000");
        assert_eq!(desc.transport, AdapterTransport::TcpElm);
        assert_eq!(desc.port_name, "192.168.1.10:35000");
        assert!(!desc.preferred);
        // Missing port separator
        assert!(select(Some("tcp:192.168.1.10")).is_err());
        // Port zero
        assert!(select(Some("tcp:192.168.1.10:0")).is_err());
        // Empty host
        assert!(select(Some("tcp::35000")).is_err());
        // Non-numeric port
        assert!(select(Some("tcp:192.168.1.10:abc")).is_err());
    }

    #[cfg(windows)]
    #[test]
    #[ignore = "Read-only native Windows device-inventory probe; never opens serial ports"]
    fn native_windows_device_inventory() {
        let adapters = discover().unwrap();
        println!("{}", serde_json::to_string_pretty(&adapters).unwrap());
    }
}
