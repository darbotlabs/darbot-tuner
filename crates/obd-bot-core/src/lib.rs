//! Native, read-only generic OBD acquisition with one serial owner and cached consumers.
//!
//! Construction and discovery never establish vehicle connectivity. Only a positive
//! supported-PID response and an actually negotiated ELM protocol establish it.

pub mod analysis;
pub mod can_trace;
mod diagnostics;
mod discovery;
mod dtc_descriptions;
mod engine;
mod ford_acquisition;
pub use darbot_vehicle_model::*;
pub use fobd;
pub use fobd::{FordReadReport, FordSignalReading};
pub use ford_acquisition::{FordAcquisitionStatus, FordChannelStatus};
mod polling;
mod protocol;
mod recording;
mod signals;
#[cfg(windows)]
mod windows_discovery;

pub use engine::ObdBot;
pub use recording::migrate_recordings;
