#![cfg_attr(
    all(target_os = "windows", feature = "desktop", not(debug_assertions)),
    windows_subsystem = "windows"
)]

use std::{
    error::Error,
    io::{self, Write},
    net::{Ipv4Addr, SocketAddr},
    path::PathBuf,
    sync::Arc,
    time::Duration,
};

use clap::Parser;
use obd_bot::server::{router, AppState};
use obd_bot_core::ObdBot;
use serde_json::json;
use tokio::{
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader},
    net::{TcpListener, TcpStream},
    sync::oneshot,
};
use tracing_subscriber::EnvFilter;

#[derive(Parser)]
#[command(
    name = "obd-bot",
    version,
    about = "Darbot Tuner native Rust service and Tauri desktop"
)]
struct Arguments {
    #[arg(
        long,
        help = "Serve the same native HTTP API without opening a desktop window"
    )]
    headless: bool,
    #[arg(
        long,
        default_value_t = 8766,
        help = "Loopback port; use 0 for an OS-assigned available port"
    )]
    port: u16,
    #[arg(
        long,
        value_name = "DIRECTORY",
        help = "Override the Documents datalog directory and isolate the desktop profile (never accepted from HTTP clients)"
    )]
    data_dir: Option<PathBuf>,
}

fn main() {
    if let Err(error) = run() {
        eprintln!(
            "{}",
            json!({
                "event": "startup_or_runtime_error",
                "service": "Darbot Tuner",
                "runtime": "rust",
                "message": error.to_string(),
                "process_id": std::process::id()
            })
        );
        std::process::exit(1);
    }
}

fn run() -> Result<(), Box<dyn Error>> {
    let arguments = Arguments::parse();
    let _ = tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| EnvFilter::new("obd_bot=info,tower_http=warn")),
        )
        .with_writer(io::stderr)
        .try_init();
    // An explicitly isolated instance must not share WebView2's browser profile
    // with another running build. Keep the default profile unchanged otherwise.
    let webview_data_dir = arguments
        .data_dir
        .as_ref()
        .map(|directory| std::path::absolute(directory).map(|path| path.join("webview")))
        .transpose()?;
    let data_dir = match arguments.data_dir {
        Some(directory) => directory,
        None => {
            let directory = default_data_dir();
            if let Some(previous) = legacy_data_dir() {
                obd_bot_core::migrate_recordings(&previous, &directory)?;
            }
            directory
        }
    };
    let engine = Arc::new(ObdBot::new(data_dir)?);
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .thread_name("obd-bot-http")
        .build()?;
    let listener = runtime
        .block_on(TcpListener::bind((Ipv4Addr::LOCALHOST, arguments.port)))
        .map_err(|error| {
            io::Error::new(
                error.kind(),
                format!(
                    "Cannot bind native service to 127.0.0.1:{}: {error}. Choose --port 0 or a different --port.",
                    arguments.port
                ),
            )
        })?;
    let address = listener.local_addr()?;
    let headless = arguments.headless || !cfg!(feature = "desktop");
    let state = AppState::new(engine.clone(), address, headless);
    let origin = state.origin.clone();
    let app = router(state);
    let (shutdown_tx, shutdown_rx) = oneshot::channel::<()>();
    let mut server = runtime.spawn(async move {
        axum::serve(listener, app)
            .with_graceful_shutdown(async {
                let _ = shutdown_rx.await;
            })
            .await
    });
    runtime.block_on(wait_until_ready(address))?;
    println!(
        "{}",
        json!({
            "event": "ready",
            "status": "listening",
            "service": "Darbot Tuner",
            "engine": "OBD Bot",
            "runtime": "rust",
            "desktop": "tauri",
            "desktop_enabled": cfg!(feature = "desktop"),
            "mode": if headless { "headless" } else { "desktop" },
            "url": origin,
            "address": address.to_string(),
            "version": env!("CARGO_PKG_VERSION"),
            "process_id": std::process::id()
        })
    );
    io::stdout().flush()?;
    let result: Result<(), Box<dyn Error>> = if headless {
        runtime.block_on(async {
            tokio::select! {
                signal = tokio::signal::ctrl_c() => {
                    signal?;
                    Ok(())
                }
                result = &mut server => {
                    match result {
                        Ok(Ok(())) => Err(io::Error::other("Native HTTP service stopped unexpectedly").into()),
                        Ok(Err(error)) => Err(error.into()),
                        Err(error) => Err(error.into()),
                    }
                }
            }
        })
    } else {
        run_desktop(origin, webview_data_dir)
    };
    let _ = shutdown_tx.send(());
    runtime.block_on(async {
        if !server.is_finished() {
            let _ = tokio::time::timeout(Duration::from_secs(2), &mut server).await;
        }
        let cleanup = tokio::task::spawn_blocking(move || {
            if let Err(error) = engine.stop_recording() {
                tracing::warn!(%error, "Recorder shutdown did not complete cleanly");
            }
            if let Err(error) = engine.disconnect() {
                tracing::warn!(%error, "Adapter shutdown did not complete cleanly");
            }
        });
        let _ = tokio::time::timeout(Duration::from_secs(10), cleanup).await;
    });
    runtime.shutdown_timeout(Duration::from_secs(2));
    result
}

fn default_data_dir() -> PathBuf {
    directories::UserDirs::new()
        .and_then(|dirs| {
            dirs.document_dir()
                .map(|path| path.join("DarbotTuner").join("Datalogs"))
        })
        .or_else(legacy_data_dir)
        .unwrap_or_else(|| PathBuf::from("obd-bot-data"))
}

fn legacy_data_dir() -> Option<PathBuf> {
    directories::ProjectDirs::from("io", "Darbot", "DarbotTuner")
        .map(|project| project.data_local_dir().join("obd-bot"))
}

async fn wait_until_ready(address: SocketAddr) -> io::Result<()> {
    tokio::time::timeout(Duration::from_secs(10), async {
        loop {
            if let Ok(mut stream) = TcpStream::connect(address).await {
                let request =
                    format!("GET /health HTTP/1.1\r\nHost: {address}\r\nConnection: close\r\n\r\n");
                if stream.write_all(request.as_bytes()).await.is_ok() {
                    let mut line = String::new();
                    if BufReader::new(stream).read_line(&mut line).await.is_ok()
                        && line.starts_with("HTTP/1.1 200 ")
                    {
                        return Ok(());
                    }
                }
            }
            tokio::time::sleep(Duration::from_millis(25)).await;
        }
    })
    .await
    .map_err(|_| {
        io::Error::new(
            io::ErrorKind::TimedOut,
            "The bound native HTTP service did not become healthy within 10 seconds",
        )
    })?
}

#[cfg(feature = "desktop")]
fn run_desktop(origin: String, webview_data_dir: Option<PathBuf>) -> Result<(), Box<dyn Error>> {
    tauri::Builder::default()
        .setup(move |app| {
            let url: tauri::Url = origin.parse()?;
            let permitted_origin = origin.clone();
            let mut window =
                tauri::WebviewWindowBuilder::new(app, "main", tauri::WebviewUrl::External(url))
                    .title("Darbot Tuner — OBD Bot")
                    .inner_size(1500.0, 1000.0)
                    .min_inner_size(1080.0, 720.0)
                    .on_navigation(move |url| {
                        url.origin().ascii_serialization() == permitted_origin
                    });
            if let Some(directory) = webview_data_dir {
                window = window.data_directory(directory);
            }
            window.build()?;
            Ok(())
        })
        .run(tauri::generate_context!())?;
    Ok(())
}

#[cfg(not(feature = "desktop"))]
fn run_desktop(_origin: String, _webview_data_dir: Option<PathBuf>) -> Result<(), Box<dyn Error>> {
    Err(io::Error::other("This build has no desktop feature; use --headless").into())
}
