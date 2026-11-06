use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};

use crate::{EngineError, ErrorCode, SignalDefinition};

/// An RFC 6901 pointer into the canonical snapshot. Dots are literal ID bytes;
/// the slash separating a Ford responder must not become a path separator.
pub fn observation_pointer(signal_id: &str) -> String {
    format!(
        "/observations/{}",
        signal_id.replace('~', "~0").replace('/', "~1")
    )
}

#[derive(Clone, Debug, Serialize)]
pub struct SignalBinding {
    pub snapshot_schema: &'static str,
    pub signal_id: String,
    pub observation_pointer: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct SignalCard {
    pub schema_version: &'static str,
    pub kind: &'static str,
    pub binding: SignalBinding,
    pub definition: SignalDefinition,
}

pub fn signal_cards(definitions: &[SignalDefinition]) -> Vec<SignalCard> {
    definitions
        .iter()
        .map(|definition| SignalCard {
            schema_version: "1.0",
            kind: "vehicle_signal_definition",
            binding: SignalBinding {
                snapshot_schema: "2.0",
                signal_id: definition.id.clone(),
                observation_pointer: observation_pointer(&definition.id),
            },
            definition: definition.clone(),
        })
        .collect()
}

/// User-selected presentation labels, never detected identity or drive mode.
#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct CardContext {
    pub vehicle_view: Option<String>,
    pub drive_mode_view: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ComposeCards {
    pub signal_ids: Vec<String>,
    #[serde(default)]
    pub context: CardContext,
}

#[derive(Debug, Serialize)]
pub struct CardDeck {
    pub schema_version: &'static str,
    pub kind: &'static str,
    pub context: CardContext,
    pub context_is_vehicle_detection: bool,
    pub acquisition: &'static str,
    pub cards: Vec<SignalCard>,
}

/// Compose definitions only. This function cannot access a vehicle, a recording,
/// a VIN, a filesystem or an agent executor. Imported instructions are not run.
pub fn compose_cards(
    definitions: &[SignalDefinition],
    input: ComposeCards,
) -> Result<CardDeck, EngineError> {
    let invalid = |message| EngineError::new(ErrorCode::InvalidInput, message);
    if input.signal_ids.is_empty() || input.signal_ids.len() > 128 {
        return Err(invalid("Choose between 1 and 128 signal definitions"));
    }
    for label in [&input.context.vehicle_view, &input.context.drive_mode_view]
        .into_iter()
        .flatten()
    {
        if label.len() > 128 || label.chars().any(char::is_control) {
            return Err(invalid(
                "View labels must be at most 128 bytes without control characters",
            ));
        }
    }
    let mut seen = BTreeSet::new();
    let mut selected = Vec::with_capacity(input.signal_ids.len());
    for id in &input.signal_ids {
        if id.len() > 256 || !seen.insert(id) {
            return Err(invalid("Signal IDs must be bounded and unique"));
        }
        let definition = definitions
            .iter()
            .find(|item| &item.id == id)
            .ok_or_else(|| {
                invalid("Unknown signal ID; no definition or vehicle support was inferred")
            })?;
        selected.push(definition.clone());
    }
    Ok(CardDeck {
        schema_version: "1.0",
        kind: "vehicle_signal_deck",
        context: input.context,
        context_is_vehicle_detection: false,
        acquisition: "none",
        cards: signal_cards(&selected),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::SignalRequest;

    fn definition(id: &str) -> SignalDefinition {
        SignalDefinition {
            id: id.into(),
            label: "Example definition".into(),
            legacy_command: None,
            mode: None,
            pid: None,
            request: SignalRequest::FordDid {
                catalog_id: "fobd.example".into(),
                did: 0x1674,
                request_can_id: 0x7E0,
                response_can_id: 0x7E8,
            },
            provenance: None,
            unit: None,
            minimum_interval_ms: 1000,
        }
    }

    #[test]
    fn pointer_resolves_exact_id_without_normalizing_or_colliding() {
        let id = "fobd.example.with.dots/~7E8";
        let document = serde_json::json!({"observations": {id: {"value": 0}}});
        assert_eq!(
            document.pointer(&observation_pointer(id)).unwrap()["value"],
            0
        );
        assert_ne!(
            observation_pointer("fobd.example/7E8"),
            observation_pointer("fobd_example_7E8")
        );
    }

    #[test]
    fn decks_are_ordered_definitions_not_live_data_or_vehicle_claims() {
        let definitions = [
            definition("fobd.example/7E8"),
            definition("fobd.example/7E9"),
        ];
        let input = ComposeCards {
            signal_ids: definitions.iter().rev().map(|d| d.id.clone()).collect(),
            context: CardContext {
                vehicle_view: Some("2017 Raptor".into()),
                drive_mode_view: Some("Sport".into()),
            },
        };
        let deck = compose_cards(&definitions, input).unwrap();
        assert_eq!(deck.cards[0].binding.signal_id, "fobd.example/7E9");
        assert!(!deck.context_is_vehicle_detection);
        assert_eq!(deck.acquisition, "none");
        let json = serde_json::to_value(deck).unwrap();
        assert!(json.get("observations").is_none());
        assert!(json.get("connection").is_none());
        assert!(json.get("vin").is_none());
    }

    #[test]
    fn reject_unknown_duplicate_empty_and_executable_fields() {
        let definitions = [definition("fobd.example/7E8")];
        for ids in [
            vec![],
            vec!["missing"],
            vec!["fobd.example/7E8", "fobd.example/7E8"],
        ] {
            assert!(compose_cards(
                &definitions,
                ComposeCards {
                    signal_ids: ids.into_iter().map(str::to_owned).collect(),
                    context: CardContext::default()
                }
            )
            .is_err());
        }
        assert!(
            serde_json::from_str::<ComposeCards>(r#"{"signal_ids":[],"command":"execute"}"#)
                .is_err()
        );
    }
}
