//! Native, read-only generic OBD acquisition with one serial owner and cached consumers.
//!
//! Construction and discovery never establish vehicle connectivity. Only a positive
//! supported-PID response and an actually negotiated ELM protocol establish it.

pub mod can_trace;
mod diagnostics;
mod discovery;
mod dtc_descriptions;
mod engine;
pub mod fobd;
mod models;
mod polling;
mod protocol;
mod recording;
mod signals;
#[cfg(windows)]
mod windows_discovery;

pub use engine::ObdBot;
pub use models::*;
