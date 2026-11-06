//! Opt-in enhanced acquisition policy. The existing serial owner performs all I/O.
use std::collections::BTreeMap;
use std::time::{Duration, Instant};

use serde::Serialize;

use crate::{EngineError, ErrorCode, FordReadReport};

#[derive(Clone, Debug, Serialize)]
pub struct FordChannelStatus {
    pub catalog_id: String,
    pub state: &'static str,
    pub successful_reads: u64,
    pub reason: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
pub struct FordAcquisitionStatus {
    pub vehicle_connected: bool,
    pub channels: Vec<FordChannelStatus>,
    pub vehicle_applicability_verified: bool,
}

struct Channel {
    status: FordChannelStatus,
    due: Instant,
}

#[derive(Default)]
pub(crate) struct FordPolling {
    channels: BTreeMap<String, Channel>,
    generic_queries: u8,
}

impl FordPolling {
    pub fn replace(&mut self, ids: &[String], now: Instant) -> Result<(), EngineError> {
        if ids.len() > crate::fobd::definitions().len()
            || ids.iter().any(|id| crate::fobd::lookup(id).is_none())
        {
            return Err(EngineError::new(ErrorCode::InvalidInput,
                "Use only catalog IDs returned by /api/v1/fobd/catalog; raw requests are not accepted"));
        }
        // Validate the complete selection before replacing an existing stream.
        self.channels = ids
            .iter()
            .map(|id| {
                (
                    id.clone(),
                    Channel {
                        status: FordChannelStatus {
                            catalog_id: id.clone(),
                            state: "waiting",
                            successful_reads: 0,
                            reason: None,
                        },
                        due: now,
                    },
                )
            })
            .collect();
        self.generic_queries = 0;
        Ok(())
    }

    pub fn status(&self, vehicle_connected: bool) -> FordAcquisitionStatus {
        FordAcquisitionStatus {
            vehicle_connected,
            channels: self
                .channels
                .values()
                .map(|channel| channel.status.clone())
                .collect(),
            vehicle_applicability_verified: false,
        }
    }

    pub fn generic_completed(&mut self) {
        self.generic_queries = self.generic_queries.saturating_add(1);
    }

    pub fn select(&self, now: Instant) -> Option<String> {
        // Bound enhanced traffic and retain foreground/background generic fairness.
        if self.generic_queries < 4 {
            return None;
        }
        self.channels
            .iter()
            .filter(|(_, channel)| channel.status.state != "suspended" && channel.due <= now)
            .min_by_key(|(_, channel)| channel.due)
            .map(|(id, _)| id.clone())
    }

    pub fn completed(
        &mut self,
        id: &str,
        report: Result<&FordReadReport, &EngineError>,
        now: Instant,
    ) {
        self.generic_queries = 0;
        let Some(channel) = self.channels.get_mut(id) else {
            return;
        };
        match report {
            Ok(report) if !report.observations.is_empty() => {
                channel.status.state = "active";
                channel.status.successful_reads = channel.status.successful_reads.saturating_add(1);
                channel.status.reason = (!report.errors.is_empty()).then(|| {
                    report
                        .errors
                        .iter()
                        .map(|error| error.message.as_str())
                        .collect::<Vec<_>>()
                        .join("; ")
                });
                channel.due = now + Duration::from_millis(report.definition.minimum_interval_ms);
            }
            result => {
                // A rejected or unanswered route must not be hammered automatically.
                // This suspends this selected catalog request, not the whole transmission.
                channel.status.state = "suspended";
                channel.status.reason = Some(match result {
                    Ok(report) => report
                        .errors
                        .iter()
                        .map(|error| error.message.as_str())
                        .collect::<Vec<_>>()
                        .join("; "),
                    Err(error) => error.message.clone(),
                });
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn opt_in_validation_fairness_and_scoped_suspend() {
        let now = Instant::now();
        let gear = "fobd.transmission.current_gear".to_string();
        let temp = "fobd.transmission.fluid_temperature".to_string();
        let mut polling = FordPolling::default();
        assert_eq!(polling.select(now), None);
        polling
            .replace(&[gear.clone(), temp.clone(), temp.clone()], now)
            .unwrap();
        assert_eq!(polling.status(true).channels.len(), 2);
        assert!(polling.replace(&["221E12".into()], now).is_err());
        assert_eq!(polling.status(true).channels.len(), 2);
        for _ in 0..3 {
            polling.generic_completed();
        }
        assert_eq!(polling.select(now), None);
        polling.generic_completed();
        assert_eq!(polling.select(now), Some(gear.clone()));
        polling.completed(
            &gear,
            Err(&EngineError::new(
                ErrorCode::Unavailable,
                "request rejected",
            )),
            now,
        );
        for _ in 0..4 {
            polling.generic_completed();
        }
        assert_eq!(polling.select(now), Some(temp));
        assert_eq!(polling.status(true).channels[0].state, "suspended");
        polling.replace(&[], now).unwrap();
        assert!(polling.status(false).channels.is_empty());
    }
}
