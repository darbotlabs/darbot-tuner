use std::collections::BTreeMap;
use std::fs;
use std::path::Path;
use std::time::{Duration, Instant};

use chrono::{DateTime, Utc};
use rusqlite::{params, Connection, OptionalExtension};

use crate::{
    ConnectionState, EngineError, ErrorCode, ObservationQuality, RecordedSession,
    RecordingDescriptor, RecordingStatus, TelemetrySnapshot,
};

const MAX_SESSION_SNAPSHOTS: u64 = 10_000;
const MAX_SESSION_BYTES: u64 = 64 * 1024 * 1024;
const MAX_CATALOG_ENTRIES: usize = 10_000;

pub fn migrate_recordings(source: &Path, target: &Path) -> Result<(), EngineError> {
    let source_database = source.join("obd-bot.sqlite3");
    if source == target
        || !source_database.try_exists().map_err(|error| {
            EngineError::io(
                "Could not inspect the previous native recording store",
                error,
            )
        })?
    {
        return Ok(());
    }
    fs::create_dir_all(target).map_err(|error| {
        EngineError::io("Could not create the Documents recording directory", error)
    })?;
    let target_database = target.join("obd-bot.sqlite3");
    if target_database.try_exists().map_err(|error| {
        EngineError::io("Could not inspect the Documents recording store", error)
    })? {
        return Ok(());
    }
    let lease = fs::File::options()
        .create(true)
        .truncate(false)
        .read(true)
        .write(true)
        .open(target.join("obd-bot.lock"))
        .map_err(|error| {
            EngineError::io("Could not lock the Documents recording directory", error)
        })?;
    lease.try_lock().map_err(|error| {
        EngineError::new(
            ErrorCode::Unavailable,
            format!("The Documents recording migration is already running: {error}"),
        )
    })?;
    if target_database.try_exists().map_err(|error| {
        EngineError::io("Could not recheck the Documents recording store", error)
    })? {
        return Ok(());
    }
    let staged = target.join("obd-bot.sqlite3.migrating");
    if staged.try_exists().map_err(|error| {
        EngineError::io(
            "Could not inspect an interrupted recording migration",
            error,
        )
    })? {
        fs::remove_file(&staged).map_err(|error| {
            EngineError::io("Could not clear an interrupted recording migration", error)
        })?;
    }
    let database =
        Connection::open_with_flags(&source_database, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
            .map_err(|error| {
            EngineError::io("Could not open the previous native recording store", error)
        })?;
    database
        .busy_timeout(Duration::from_secs(5))
        .map_err(|error| {
            EngineError::io("Could not wait for the previous recording store", error)
        })?;
    let staged_name = staged.to_str().ok_or_else(|| {
        EngineError::new(
            ErrorCode::IoFailure,
            "The Documents recording migration path is not valid Unicode",
        )
    })?;
    database
        .execute("VACUUM INTO ?1", [staged_name])
        .map_err(|error| {
            EngineError::io("Could not preserve the previous recording store", error)
        })?;
    if !staged.try_exists().map_err(|error| {
        EngineError::io("Could not inspect the preserved recording store", error)
    })? {
        return Err(EngineError::new(
            ErrorCode::IoFailure,
            "SQLite did not produce the preserved recording store",
        ));
    }
    fs::rename(&staged, &target_database).map_err(|error| {
        EngineError::io("Could not activate the preserved recording store", error)
    })?;
    Ok(())
}

pub(crate) struct Recorder {
    database: Connection,
    _lease: Option<fs::File>,
    status: RecordingStatus,
    next_tick: Option<Instant>,
    last_observation: Option<BTreeMap<String, DateTime<Utc>>>,
}

impl Recorder {
    pub fn open(data_dir: &Path) -> Result<Self, EngineError> {
        fs::create_dir_all(data_dir).map_err(|error| {
            EngineError::io("Could not create the native recording directory", error)
        })?;
        let lease = fs::File::options()
            .create(true)
            .truncate(false)
            .read(true)
            .write(true)
            .open(data_dir.join("obd-bot.lock"))
            .map_err(|error| {
                EngineError::io("Could not open the native data-directory lease", error)
            })?;
        lease.try_lock().map_err(|error| EngineError::new(
            ErrorCode::Unavailable,
            format!("The native recording store is owned by another process or cannot be locked: {error}"),
        ))?;
        let database = Connection::open(data_dir.join("obd-bot.sqlite3"))
            .map_err(|error| EngineError::io("Could not open the native recording store", error))?;
        Self::initialize(database, Some(lease))
    }

    fn initialize(mut database: Connection, lease: Option<fs::File>) -> Result<Self, EngineError> {
        database
            .busy_timeout(Duration::from_secs(1))
            .and_then(|_| {
                database.execute_batch(
                    "PRAGMA foreign_keys=ON;
                     PRAGMA trusted_schema=OFF;
                     PRAGMA temp_store=MEMORY;
                     PRAGMA journal_mode=WAL;
                     PRAGMA synchronous=FULL;",
                )
            })
            .map_err(|error| {
                EngineError::io("Could not configure durable SQLite recording", error)
            })?;
        let version: u32 = database
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .map_err(|error| EngineError::io("Could not inspect recording migrations", error))?;
        if version > 1 {
            return Err(EngineError::new(
                ErrorCode::Unsupported,
                "The recording database was created by a newer OBD Bot schema",
            ));
        }
        if version == 0 {
            let transaction = database
                .transaction()
                .map_err(|error| EngineError::io("Could not start recording migration", error))?;
            transaction
                .execute_batch(
                    "CREATE TABLE sessions (
                         id TEXT PRIMARY KEY NOT NULL,
                         started_at TEXT NOT NULL,
                         ended_at TEXT,
                         sample_count INTEGER NOT NULL DEFAULT 0 CHECK(sample_count >= 0),
                         byte_count INTEGER NOT NULL DEFAULT 0 CHECK(byte_count >= 0)
                     );
                     CREATE TABLE snapshots (
                         session_id TEXT NOT NULL REFERENCES sessions(id),
                         sequence INTEGER NOT NULL,
                         captured_at TEXT NOT NULL,
                         snapshot_json TEXT NOT NULL,
                         PRIMARY KEY(session_id, sequence)
                     );
                     PRAGMA user_version=1;",
                )
                .and_then(|_| transaction.commit())
                .map_err(|error| EngineError::io("Native recording migration failed", error))?;
        }
        let interrupted = database
            .execute(
                "UPDATE sessions SET ended_at=?1 WHERE ended_at IS NULL",
                [Utc::now().to_rfc3339()],
            )
            .map_err(|error| {
                EngineError::io("Could not close interrupted recording descriptors", error)
            })?;
        Ok(Self {
            database,
            _lease: lease,
            status: RecordingStatus {
                error: (interrupted > 0).then(|| {
                    "An interrupted recording was finalized at service startup; saved observation timestamps were preserved".into()
                }),
                ..RecordingStatus::default()
            },
            next_tick: None,
            last_observation: None,
        })
    }

    pub fn status(&self) -> RecordingStatus {
        self.status.clone()
    }

    pub fn start(
        &mut self,
        interval_ms: u64,
        snapshot: &TelemetrySnapshot,
    ) -> Result<RecordingStatus, EngineError> {
        if !(200..=3_600_000).contains(&interval_ms) {
            return Err(EngineError::new(
                ErrorCode::InvalidInput,
                "Recording interval_ms must be between 200 and 3600000",
            ));
        }
        if self.status.recording {
            return Ok(self.status());
        }
        if !snapshot.connection.vehicle_connected {
            return Err(EngineError::new(
                ErrorCode::Disconnected,
                "A validated live vehicle connection is required before recording",
            ));
        }
        if live_observation_stamps(snapshot).is_empty() {
            return Err(EngineError::new(
                ErrorCode::Unavailable,
                "No real live signal observation is cached yet; no recording was created",
            ));
        }
        let count: u64 = self
            .database
            .query_row("SELECT COUNT(*) FROM sessions", [], |row| {
                unsigned_column(row, 0)
            })
            .map_err(|error| EngineError::io("Could not inspect recording capacity", error))?;
        if count >= MAX_CATALOG_ENTRIES as u64 {
            return Err(EngineError::new(
                ErrorCode::Unavailable,
                "The bounded recording catalog is full",
            ));
        }
        let id = uuid::Uuid::new_v4().to_string();
        let started_at = Utc::now();
        self.database
            .execute(
                "INSERT INTO sessions(id, started_at) VALUES (?1, ?2)",
                params![id, started_at.to_rfc3339()],
            )
            .map_err(|error| EngineError::io("Could not create a durable recording", error))?;
        self.status = RecordingStatus {
            recording: true,
            session_id: Some(id),
            started_at: Some(started_at),
            sample_count: 0,
            interval_ms: Some(interval_ms),
            error: None,
        };
        self.last_observation = None;
        self.next_tick = Some(Instant::now() + Duration::from_millis(interval_ms));
        if let Err(error) = self.append(snapshot) {
            self.fail(&error.message);
            return Err(error);
        }
        Ok(self.status())
    }

    pub fn stop(&mut self) -> Result<RecordingStatus, EngineError> {
        if self.status.recording {
            self.status.recording = false;
            self.next_tick = None;
            if let Some(id) = &self.status.session_id {
                if let Err(error) = self.database.execute(
                    "UPDATE sessions SET ended_at=?1 WHERE id=?2 AND ended_at IS NULL",
                    params![Utc::now().to_rfc3339(), id],
                ) {
                    let error =
                        EngineError::io("Could not finalize the recording descriptor", error);
                    self.status.error = Some(error.message.clone());
                    return Err(error);
                }
            }
        }
        Ok(self.status())
    }

    pub fn stop_with_reason(&mut self, reason: &str) {
        if self.status.recording {
            self.fail(reason);
        }
    }

    fn fail(&mut self, reason: &str) {
        let result = self.stop();
        self.status.error = Some(match result {
            Ok(_) => reason.into(),
            Err(error) => format!("{reason}; {}", error.message),
        });
    }

    pub fn tick(&mut self, snapshot: &TelemetrySnapshot) {
        if !self.status.recording
            || self
                .next_tick
                .is_none_or(|deadline| Instant::now() < deadline)
        {
            return;
        }
        self.next_tick =
            Some(Instant::now() + Duration::from_millis(self.status.interval_ms.unwrap_or(1000)));
        if !snapshot.connection.vehicle_connected {
            self.fail("Recording stopped because the live vehicle connection was lost");
            return;
        }
        if let Err(error) = self.append(snapshot) {
            tracing::error!(code = %error.code, error = %error.message, "Native recording stopped");
            self.fail(&error.message);
        }
    }

    fn append(&mut self, snapshot: &TelemetrySnapshot) -> Result<(), EngineError> {
        let observed_at = live_observation_stamps(snapshot);
        if observed_at.is_empty() {
            return Ok(());
        }
        if self.last_observation.as_ref() == Some(&observed_at) {
            return Ok(());
        }
        let json = serde_json::to_string(snapshot).map_err(|error| {
            EngineError::io("Could not serialize the cached observation", error)
        })?;
        let id = self.status.session_id.as_ref().ok_or_else(|| {
            EngineError::new(ErrorCode::Unavailable, "No recording session is active")
        })?;
        let transaction = self
            .database
            .transaction()
            .map_err(|error| EngineError::io("Could not begin the recording transaction", error))?;
        let (count, bytes): (u64, u64) = transaction
            .query_row(
                "SELECT sample_count, byte_count FROM sessions WHERE id=?1",
                [id],
                |row| Ok((unsigned_column(row, 0)?, unsigned_column(row, 1)?)),
            )
            .map_err(|error| EngineError::io("Could not read recording bounds", error))?;
        if count >= MAX_SESSION_SNAPSHOTS || bytes + json.len() as u64 > MAX_SESSION_BYTES {
            return Err(EngineError::new(
                ErrorCode::Unavailable,
                "Recording reached its safety limit (10000 snapshots or 64 MiB per session)",
            ));
        }
        let sequence = sql_integer(count)?;
        let json_size = sql_integer(json.len() as u64)?;
        transaction
            .execute(
                "INSERT INTO snapshots(session_id, sequence, captured_at, snapshot_json)
                 VALUES (?1, ?2, ?3, ?4)",
                params![id, sequence, snapshot.generated_at.to_rfc3339(), json],
            )
            .and_then(|_| {
                transaction.execute(
                    "UPDATE sessions SET sample_count=sample_count+1, byte_count=byte_count+?1 WHERE id=?2",
                    params![json_size, id],
                )
            })
            .and_then(|_| transaction.commit())
            .map_err(|error| EngineError::io("Could not durably save the cached snapshot", error))?;
        self.status.sample_count = count + 1;
        self.last_observation = Some(observed_at);
        Ok(())
    }
}

fn open_reader(data_dir: &Path) -> Result<Connection, EngineError> {
    let database = Connection::open_with_flags(
        data_dir.join("obd-bot.sqlite3"),
        rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
    )
    .map_err(|error| EngineError::io("Could not open the offline recording reader", error))?;
    database
        .busy_timeout(Duration::from_secs(1))
        .and_then(|_| {
            database.execute_batch(
                "PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY;",
            )
        })
        .map_err(|error| {
            EngineError::io("Could not configure the offline recording reader", error)
        })?;
    Ok(database)
}

pub(crate) fn list(data_dir: &Path) -> Result<Vec<RecordingDescriptor>, EngineError> {
    list_from(&open_reader(data_dir)?)
}

pub(crate) fn load(data_dir: &Path, id: &str) -> Result<RecordedSession, EngineError> {
    validate_id(id)?;
    load_from(&open_reader(data_dir)?, id)
}

pub(crate) fn export_csv(data_dir: &Path, id: &str) -> Result<String, EngineError> {
    validate_id(id)?;
    export_from(&open_reader(data_dir)?, id)
}

fn list_from(database: &Connection) -> Result<Vec<RecordingDescriptor>, EngineError> {
    let mut statement = database
        .prepare(
            "SELECT id, started_at, ended_at, sample_count
                 FROM sessions ORDER BY started_at DESC LIMIT 10001",
        )
        .map_err(|error| EngineError::io("Could not list recording descriptors", error))?;
    let rows = statement
        .query_map([], descriptor_row)
        .map_err(|error| EngineError::io("Could not query recording descriptors", error))?;
    let descriptors = rows
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| EngineError::io("Invalid recording descriptor", error))?;
    if descriptors.len() > MAX_CATALOG_ENTRIES {
        return Err(EngineError::new(
            ErrorCode::Unavailable,
            "Recording catalog exceeds the bounded list limit",
        ));
    }
    Ok(descriptors)
}

fn load_from(database: &Connection, id: &str) -> Result<RecordedSession, EngineError> {
    validate_id(id)?;
    let transaction = database.unchecked_transaction().map_err(|error| {
        EngineError::io("Could not begin a consistent offline recording read", error)
    })?;
    let database = &*transaction;
    let descriptor = database
        .query_row(
            "SELECT id, started_at, ended_at, sample_count FROM sessions WHERE id=?1",
            [id],
            descriptor_row,
        )
        .optional()
        .map_err(|error| EngineError::io("Could not load the recording descriptor", error))?
        .ok_or_else(|| {
            EngineError::new(ErrorCode::Unavailable, "The recording ID does not exist")
        })?;
    if descriptor.sample_count > MAX_SESSION_SNAPSHOTS {
        return Err(EngineError::new(
            ErrorCode::Unavailable,
            "Recording exceeds the bounded replay limit",
        ));
    }
    let mut statement = database
        .prepare(
            "SELECT snapshot_json FROM snapshots WHERE session_id=?1
                 ORDER BY sequence LIMIT 10001",
        )
        .map_err(|error| EngineError::io("Could not prepare offline replay", error))?;
    let rows = statement
        .query_map([id], |row| row.get::<_, String>(0))
        .map_err(|error| EngineError::io("Could not read offline snapshots", error))?;
    let mut snapshots = Vec::new();
    let mut byte_count = 0_u64;
    for row in rows {
        let json =
            row.map_err(|error| EngineError::io("Could not read a recorded snapshot", error))?;
        byte_count += json.len() as u64;
        if byte_count > MAX_SESSION_BYTES || snapshots.len() as u64 >= MAX_SESSION_SNAPSHOTS {
            return Err(EngineError::new(
                ErrorCode::Unavailable,
                "Recording exceeds the bounded replay size",
            ));
        }
        let mut snapshot: TelemetrySnapshot = serde_json::from_str(&json)
            .map_err(|error| EngineError::io("The saved native snapshot is invalid", error))?;
        snapshot.connection.state = ConnectionState::Disconnected;
        snapshot.connection.vehicle_connected = false;
        snapshot.connection.error = Some(
            "Offline recorded session; no live vehicle connection is established by replay".into(),
        );
        for observation in snapshot
            .observations
            .values_mut()
            .chain(snapshot.module_observations.values_mut().flatten())
        {
            if observation.quality == ObservationQuality::Live {
                observation.quality = ObservationQuality::Recorded;
            }
            if let Some(provenance) = observation.provenance.as_mut() {
                if provenance.kind == "live" {
                    provenance.kind = "recorded".into();
                }
            }
            let context = "Offline recorded observation; original observation timestamp preserved";
            observation.reason = Some(match observation.reason.take() {
                Some(reason) => format!("{context}; {reason}"),
                None => context.into(),
            });
        }
        snapshots.push(snapshot);
    }
    if snapshots.len() as u64 != descriptor.sample_count {
        return Err(EngineError::new(
            ErrorCode::IoFailure,
            "Recording descriptor and persisted snapshot counts disagree",
        ));
    }
    Ok(RecordedSession {
        descriptor,
        snapshots,
    })
}

fn export_from(database: &Connection, id: &str) -> Result<String, EngineError> {
    let session = load_from(database, id)?;
    let mut writer = csv::Writer::from_writer(Vec::new());
    writer
        .write_record([
            "recording_id",
            "snapshot_generated_at",
            "signal_id",
            "source_id",
            "module_id",
            "observed_at",
            "value",
            "unit",
            "quality",
            "reason",
            "raw_hex",
            "state_json",
            "provenance_json",
        ])
        .map_err(|error| EngineError::io("Could not write CSV headers", error))?;
    for snapshot in session.snapshots {
        let observations = snapshot
            .observations
            .iter()
            .filter(|(id, _)| !snapshot.module_observations.contains_key(*id))
            .map(|(_, value)| value)
            .chain(snapshot.module_observations.values().flatten());
        for observation in observations {
            let quality = serde_json::to_value(observation.quality)
                .map_err(|error| EngineError::io("Could not encode observation quality", error))?;
            writer
                .write_record([
                    session.descriptor.id.clone(),
                    snapshot.generated_at.to_rfc3339(),
                    csv_text(&observation.signal_id),
                    csv_text(observation.source_id.as_deref().unwrap_or("")),
                    csv_text(observation.module_id.as_deref().unwrap_or("")),
                    observation
                        .observed_at
                        .map(|time| time.to_rfc3339())
                        .unwrap_or_default(),
                    observation
                        .value
                        .map(|value| value.to_string())
                        .unwrap_or_default(),
                    csv_text(observation.unit.as_deref().unwrap_or("")),
                    quality.as_str().unwrap_or("error").to_owned(),
                    csv_text(observation.reason.as_deref().unwrap_or("")),
                    csv_text(observation.raw_hex.as_deref().unwrap_or("")),
                    csv_text(
                        &observation
                            .state
                            .as_ref()
                            .map(serde_json::to_string)
                            .transpose()
                            .map_err(|error| {
                                EngineError::io("Could not encode recorded state", error)
                            })?
                            .unwrap_or_default(),
                    ),
                    csv_text(
                        &observation
                            .provenance
                            .as_ref()
                            .map(serde_json::to_string)
                            .transpose()
                            .map_err(|error| {
                                EngineError::io("Could not encode recorded provenance", error)
                            })?
                            .unwrap_or_default(),
                    ),
                ])
                .map_err(|error| {
                    EngineError::io("Could not export recorded observation CSV", error)
                })?;
        }
    }
    let bytes = writer
        .into_inner()
        .map_err(|error| EngineError::io("Could not finish the CSV export", error))?;
    String::from_utf8(bytes)
        .map_err(|error| EngineError::io("CSV export contained invalid text", error))
}
fn live_observation_stamps(snapshot: &TelemetrySnapshot) -> BTreeMap<String, DateTime<Utc>> {
    snapshot
        .observations
        .values()
        .filter(|observation| {
            observation.quality == ObservationQuality::Live && observation.value.is_some()
        })
        .filter_map(|observation| {
            observation
                .observed_at
                .map(|time| (observation.signal_id.clone(), time))
        })
        .collect()
}

fn validate_id(id: &str) -> Result<(), EngineError> {
    if uuid::Uuid::parse_str(id).is_ok_and(|parsed| parsed.to_string() == id) {
        Ok(())
    } else {
        Err(EngineError::new(
            ErrorCode::InvalidInput,
            "A canonical recording UUID is required; filesystem paths are not accepted",
        ))
    }
}

fn descriptor_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<RecordingDescriptor> {
    fn timestamp(value: String, column: usize) -> rusqlite::Result<DateTime<Utc>> {
        DateTime::parse_from_rfc3339(&value)
            .map(|value| value.with_timezone(&Utc))
            .map_err(|error| {
                rusqlite::Error::FromSqlConversionFailure(
                    column,
                    rusqlite::types::Type::Text,
                    Box::new(error),
                )
            })
    }
    Ok(RecordingDescriptor {
        id: row.get(0)?,
        started_at: timestamp(row.get(1)?, 1)?,
        ended_at: row
            .get::<_, Option<String>>(2)?
            .map(|value| timestamp(value, 2))
            .transpose()?,
        sample_count: unsigned_column(row, 3)?,
    })
}

fn unsigned_column(row: &rusqlite::Row<'_>, column: usize) -> rusqlite::Result<u64> {
    let value: i64 = row.get(column)?;
    u64::try_from(value).map_err(|error| {
        rusqlite::Error::FromSqlConversionFailure(
            column,
            rusqlite::types::Type::Integer,
            Box::new(error),
        )
    })
}

fn sql_integer(value: u64) -> Result<i64, EngineError> {
    i64::try_from(value).map_err(|error| {
        EngineError::io(
            "Recording counter exceeds SQLite's signed integer range",
            error,
        )
    })
}

fn csv_text(value: &str) -> String {
    if value.starts_with(['=', '+', '-', '@', '\t', '\r']) {
        format!("'{value}")
    } else {
        value.to_owned()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{ConnectionStatus, SignalObservation};

    #[test]
    fn typed_state_and_definition_provenance_survive_snapshot_serialization() {
        let mut snapshot = cached_snapshot();
        let observation = snapshot.observations.values_mut().next().unwrap();
        observation.state = Some(crate::SignalState::Enumeration {
            raw: 50,
            label: Some("neutral".into()),
        });
        observation.provenance = Some(crate::fobd::provenance("live"));
        let json = serde_json::to_string(&snapshot).unwrap();
        let decoded: TelemetrySnapshot = serde_json::from_str(&json).unwrap();
        let reading = decoded.observations.values().next().unwrap();
        assert!(
            matches!(&reading.state, Some(crate::SignalState::Enumeration { raw: 50, label }) if label.as_deref() == Some("neutral"))
        );
        assert!(
            !reading
                .provenance
                .as_ref()
                .unwrap()
                .validated_against_vehicle
        );
        let mut old = serde_json::to_value(reading).unwrap();
        old.as_object_mut().unwrap().remove("state");
        old.as_object_mut().unwrap().remove("provenance");
        let legacy: SignalObservation = serde_json::from_value(old).unwrap();
        assert!(legacy.state.is_none() && legacy.provenance.is_none());
    }

    fn cached_snapshot() -> TelemetrySnapshot {
        let observed_at = Utc::now();
        let observation = SignalObservation {
            signal_id: "obd2.engine_speed".into(),
            source_id: Some("parser-unit-check".into()),
            module_id: None,
            observed_at: Some(observed_at),
            value: Some(0.0),
            unit: Some("revolutions_per_minute".into()),
            quality: ObservationQuality::Live,
            reason: None,
            raw_hex: Some("410C0000".into()),
            state: None,
            provenance: None,
        };
        TelemetrySnapshot {
            schema_version: "2.0".into(),
            generated_at: observed_at,
            connection: ConnectionStatus {
                state: ConnectionState::Connected,
                vehicle_connected: true,
                ..ConnectionStatus::disconnected()
            },
            supported_signal_ids: vec![observation.signal_id.clone()],
            observations: BTreeMap::from([(observation.signal_id.clone(), observation)]),
            module_observations: BTreeMap::new(),
        }
    }

    fn memory_recorder() -> Recorder {
        Recorder::initialize(Connection::open_in_memory().unwrap(), None).unwrap()
    }

    #[test]
    fn replay_identifiers_never_accept_filesystem_paths() {
        assert!(validate_id("..\\vehicle.sqlite3").is_err());
        assert!(validate_id("C:\\vehicle.sqlite3").is_err());
        assert!(validate_id("https://example.test/recording").is_err());
        assert!(validate_id("fa570f56-de5c-48af-a209-fad2627db76f").is_ok());
        assert_eq!(csv_text("=SUM(1,2)"), "'=SUM(1,2)");
    }

    #[test]
    fn disconnected_and_missing_samples_never_create_recordings() {
        let mut recorder = memory_recorder();
        let mut snapshot = cached_snapshot();
        snapshot.connection.vehicle_connected = false;
        assert_eq!(
            recorder.start(1000, &snapshot).unwrap_err().code,
            ErrorCode::Disconnected
        );
        assert!(list_from(&recorder.database).unwrap().is_empty());
        snapshot.connection.vehicle_connected = true;
        snapshot.observations.clear();
        assert_eq!(
            recorder.start(1000, &snapshot).unwrap_err().code,
            ErrorCode::Unavailable
        );
        assert!(list_from(&recorder.database).unwrap().is_empty());
        assert_eq!(
            recorder.start(0, &snapshot).unwrap_err().code,
            ErrorCode::InvalidInput
        );
    }

    #[test]
    fn recording_migration_preserves_the_source_and_never_replaces_an_existing_target() {
        let root = std::env::temp_dir().join(format!("obd-bot-migration-{}", uuid::Uuid::new_v4()));
        let source = root.join("previous");
        let target = root.join("documents");
        let snapshot = cached_snapshot();
        let mut recorder = Recorder::open(&source).unwrap();
        let id = recorder.start(200, &snapshot).unwrap().session_id.unwrap();
        recorder.stop().unwrap();
        drop(recorder);

        migrate_recordings(&source, &target).unwrap();
        assert!(source.join("obd-bot.sqlite3").is_file());
        assert!(target.join("obd-bot.sqlite3").is_file());
        assert_eq!(list(&target).unwrap()[0].id, id);
        assert_eq!(load(&target, &id).unwrap().snapshots.len(), 1);

        let mut recorder = Recorder::open(&source).unwrap();
        recorder.start(200, &snapshot).unwrap();
        recorder.stop().unwrap();
        drop(recorder);
        migrate_recordings(&source, &target).unwrap();
        assert_eq!(list(&source).unwrap().len(), 2);
        assert_eq!(list(&target).unwrap().len(), 1);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn sqlite_recording_preserves_timestamps_zero_and_explicit_offline_replay() {
        let mut recorder = memory_recorder();
        let mut snapshot = cached_snapshot();
        let original_time = snapshot.observations["obd2.engine_speed"].observed_at;
        let status = recorder.start(200, &snapshot).unwrap();
        assert_eq!(status.sample_count, 1);
        recorder.append(&snapshot).unwrap();
        assert_eq!(recorder.status().sample_count, 1);
        snapshot
            .observations
            .get_mut("obd2.engine_speed")
            .unwrap()
            .observed_at = original_time.map(|time| time - chrono::Duration::seconds(1));
        recorder.append(&snapshot).unwrap();
        assert_eq!(recorder.stop().unwrap().sample_count, 2);
        let id = status.session_id.unwrap();
        let session = load_from(&recorder.database, &id).unwrap();
        assert_eq!(session.snapshots.len(), 2);
        assert!(session.descriptor.ended_at.is_some());
        assert!(!session.snapshots[0].connection.vehicle_connected);
        let observation = &session.snapshots[0].observations["obd2.engine_speed"];
        assert_eq!(observation.value, Some(0.0));
        assert_eq!(observation.observed_at, original_time);
        assert_eq!(observation.quality, ObservationQuality::Recorded);
        let csv = export_from(&recorder.database, &id).unwrap();
        let mut reader = csv::Reader::from_reader(csv.as_bytes());
        let row = reader.records().next().unwrap().unwrap();
        assert_eq!(&row[6], "0");
        assert_eq!(&row[8], "recorded");
        assert_eq!(&row[5], original_time.unwrap().to_rfc3339());
        assert_eq!(
            load_from(&recorder.database, "fa570f56-de5c-48af-a209-fad2627db76f")
                .unwrap_err()
                .code,
            ErrorCode::Unavailable,
        );
    }

    #[test]
    fn every_ecu_survives_recording_replay_and_csv_without_duplicate_dashboard_alias() {
        let mut recorder = memory_recorder();
        let mut snapshot = cached_snapshot();
        let mut pcm = snapshot.observations["obd2.engine_speed"].clone();
        pcm.module_id = Some("7E8".into());
        let mut tcm = pcm.clone();
        tcm.module_id = Some("7E9".into());
        tcm.value = Some(800.0);
        snapshot
            .module_observations
            .insert(pcm.signal_id.clone(), vec![pcm, tcm]);
        let id = recorder.start(200, &snapshot).unwrap().session_id.unwrap();
        recorder.stop().unwrap();
        let session = load_from(&recorder.database, &id).unwrap();
        let readings = &session.snapshots[0].module_observations["obd2.engine_speed"];
        assert_eq!(readings.len(), 2);
        assert!(readings
            .iter()
            .all(|reading| reading.quality == ObservationQuality::Recorded));
        let csv = export_from(&recorder.database, &id).unwrap();
        let rows = csv::Reader::from_reader(csv.as_bytes())
            .records()
            .collect::<Result<Vec<_>, _>>()
            .unwrap();
        assert_eq!(rows.len(), 2);
        assert_eq!(&rows[0][4], "7E8");
        assert_eq!(&rows[1][4], "7E9");
    }

    #[test]
    fn recording_loss_and_size_limits_finalize_without_extra_samples() {
        let mut recorder = memory_recorder();
        let mut snapshot = cached_snapshot();
        let id = recorder.start(200, &snapshot).unwrap().session_id.unwrap();
        recorder
            .database
            .execute(
                "UPDATE sessions SET byte_count=?1 WHERE id=?2",
                params![sql_integer(MAX_SESSION_BYTES).unwrap(), id],
            )
            .unwrap();
        snapshot
            .observations
            .get_mut("obd2.engine_speed")
            .unwrap()
            .observed_at = Some(Utc::now() + chrono::Duration::seconds(1));
        assert_eq!(
            recorder.append(&snapshot).unwrap_err().code,
            ErrorCode::Unavailable
        );
        snapshot.connection.vehicle_connected = false;
        recorder.next_tick = Some(Instant::now());
        recorder.tick(&snapshot);
        let status = recorder.status();
        assert!(!status.recording);
        assert_eq!(status.sample_count, 1);
        assert!(status.error.unwrap().contains("connection was lost"));
        assert!(list_from(&recorder.database).unwrap()[0].ended_at.is_some());
    }
}
