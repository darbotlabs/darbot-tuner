fn main() {
    println!("cargo:rerun-if-changed=../../../darbot_tuner/web_app");
    #[cfg(feature = "desktop")]
    {
        let attributes = tauri_build::Attributes::new();
        #[cfg(target_os = "windows")]
        let attributes = {
            let icon_path =
                std::path::PathBuf::from(std::env::var_os("OUT_DIR").expect("Cargo OUT_DIR"))
                    .join("obd-bot.ico");
            std::fs::write(&icon_path, application_icon()).expect("write native application icon");
            attributes.windows_attributes(
                tauri_build::WindowsAttributes::new().window_icon_path(icon_path),
            )
        };
        tauri_build::try_build(attributes).expect("build Tauri application resources");
    }
}

#[cfg(all(feature = "desktop", target_os = "windows"))]
fn application_icon() -> Vec<u8> {
    let size = 32_u32;
    let image_bytes = 40 + size * size * 4 + size * 4;
    let mut icon = Vec::new();
    for value in [0_u16, 1, 1] {
        icon.extend(value.to_le_bytes());
    }
    icon.extend([size as u8, size as u8, 0, 0]);
    icon.extend(1_u16.to_le_bytes());
    icon.extend(32_u16.to_le_bytes());
    icon.extend(image_bytes.to_le_bytes());
    icon.extend(22_u32.to_le_bytes());
    icon.extend(40_u32.to_le_bytes());
    icon.extend((size as i32).to_le_bytes());
    icon.extend((size as i32 * 2).to_le_bytes());
    icon.extend(1_u16.to_le_bytes());
    icon.extend(32_u16.to_le_bytes());
    icon.extend(0_u32.to_le_bytes());
    icon.extend((size * size * 4).to_le_bytes());
    icon.extend([0_u8; 16]);
    for y in 0..size {
        for x in 0..size {
            let radius = (x as f32 - 15.5).powi(2) + (y as f32 - 15.5).powi(2);
            let pixel = if (75.0..155.0).contains(&radius) {
                [203, 224, 52, 255]
            } else {
                [35, 29, 22, 255]
            };
            icon.extend(pixel);
        }
    }
    icon.extend(vec![0_u8; (size * 4) as usize]);
    icon
}
