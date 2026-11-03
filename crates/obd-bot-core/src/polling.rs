use std::collections::BTreeSet;
use std::time::{Duration, Instant};

use crate::SignalDefinition;

const MAX_IDLE_WAIT: Duration = Duration::from_millis(50);
// A start-to-start spacing floor, not an extra sleep after every adapter response.
const MIN_REQUEST_INTERVAL: Duration = Duration::from_millis(50);
const MAX_FOREGROUND_BURST: u8 = 2;

pub(crate) struct PollScheduler {
    due: Vec<Instant>,
    not_before: Instant,
    foreground_burst: u8,
}

fn foreground(definition: &SignalDefinition) -> bool {
    matches!(
        definition.id.as_str(),
        "obd2.engine_speed" | "obd2.vehicle_speed"
    )
}

impl PollScheduler {
    pub fn new(count: usize, now: Instant) -> Self {
        Self {
            due: vec![now; count],
            not_before: now,
            foreground_burst: 0,
        }
    }

    pub fn wait_time(
        &self,
        definitions: &[SignalDefinition],
        supported: &BTreeSet<u8>,
        next_health: Instant,
        now: Instant,
    ) -> Duration {
        let next_signal = definitions
            .iter()
            .enumerate()
            .filter(|(_, definition)| {
                definition
                    .obd_request()
                    .is_some_and(|(_, pid)| supported.contains(&pid))
            })
            .map(|(index, _)| self.due[index].max(self.not_before))
            .min()
            .unwrap_or(next_health);
        next_signal
            .min(next_health)
            .saturating_duration_since(now)
            .min(MAX_IDLE_WAIT)
    }

    pub fn select(
        &mut self,
        definitions: &[SignalDefinition],
        supported: &BTreeSet<u8>,
        now: Instant,
    ) -> Option<usize> {
        if now < self.not_before {
            return None;
        }
        let oldest = |want_foreground| {
            definitions
                .iter()
                .enumerate()
                .filter(|(index, definition)| {
                    definition
                        .obd_request()
                        .is_some_and(|(_, pid)| supported.contains(&pid))
                        && self.due[*index] <= now
                        && foreground(definition) == want_foreground
                })
                .min_by_key(|(index, _)| (self.due[*index], *index))
                .map(|(index, _)| index)
        };
        let fast = oldest(true);
        let background = oldest(false);
        let selected = if self.foreground_burst >= MAX_FOREGROUND_BURST {
            background.or(fast)
        } else {
            fast.or(background)
        }?;
        if foreground(&definitions[selected]) {
            self.foreground_burst = self.foreground_burst.saturating_add(1);
        } else {
            self.foreground_burst = 0;
        }
        Some(selected)
    }

    pub fn started(&mut self, now: Instant) {
        self.not_before = now + MIN_REQUEST_INTERVAL;
    }

    pub fn completed(&mut self, index: usize, definition: &SignalDefinition, started: Instant) {
        self.due[index] = started + Duration::from_millis(definition.minimum_interval_ms);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ready_work_does_not_pay_an_idle_or_post_response_delay() {
        let definitions = crate::signals::definitions();
        let supported = BTreeSet::from([0x0C, 0x0D]);
        let now = Instant::now();
        let mut scheduler = PollScheduler::new(definitions.len(), now);
        assert_eq!(
            scheduler.wait_time(&definitions, &supported, now + Duration::from_secs(10), now),
            Duration::ZERO
        );
        let index = scheduler.select(&definitions, &supported, now).unwrap();
        scheduler.started(now);
        scheduler.completed(index, &definitions[index], now);
        // A 120-ms response already exceeds the 50-ms request-spacing floor.
        let after_response = now + Duration::from_millis(120);
        assert_eq!(
            scheduler.wait_time(
                &definitions,
                &supported,
                now + Duration::from_secs(10),
                after_response
            ),
            Duration::ZERO
        );
        assert_ne!(
            scheduler.select(&definitions, &supported, after_response),
            Some(index)
        );
    }

    #[test]
    fn foreground_is_frequent_and_background_cannot_starve() {
        let definitions = crate::signals::definitions();
        let supported = definitions
            .iter()
            .filter_map(|definition| definition.obd_request().map(|(_, pid)| pid))
            .collect();
        let start = Instant::now();
        let mut scheduler = PollScheduler::new(definitions.len(), start);
        let mut seen = BTreeSet::new();
        let mut burst = 0;
        let mut fast_count = 0;
        // Use enough steps to schedule every signal at least once.
        // Pattern is roughly [F, F, B] so we need ~3 × (background count) steps.
        let steps = definitions.len() * 4;
        for step in 0..steps {
            let now = start + Duration::from_millis(step as u64 * 120);
            let index = scheduler.select(&definitions, &supported, now).unwrap();
            if foreground(&definitions[index]) {
                burst += 1;
                fast_count += 1;
                assert!(burst <= 2);
            } else {
                burst = 0;
            }
            seen.insert(index);
            scheduler.started(now);
            scheduler.completed(index, &definitions[index], now);
        }
        assert_eq!(seen.len(), definitions.len());
        assert!(fast_count >= steps / 3);
    }

    #[test]
    fn unsupported_signals_are_not_scheduled_and_idle_wait_is_bounded() {
        let definitions = crate::signals::definitions();
        let now = Instant::now();
        let mut scheduler = PollScheduler::new(definitions.len(), now);
        let supported = BTreeSet::new();
        assert_eq!(scheduler.select(&definitions, &supported, now), None);
        assert_eq!(
            scheduler.wait_time(&definitions, &supported, now + Duration::from_secs(10), now),
            MAX_IDLE_WAIT
        );
    }
}
