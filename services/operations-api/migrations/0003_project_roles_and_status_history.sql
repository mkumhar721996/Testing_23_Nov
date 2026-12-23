ALTER TABLE project_members
  ADD COLUMN role text NOT NULL DEFAULT 'Developer'
  CHECK (role IN ('Project admin', 'Triager/QA', 'Developer', 'Reporter'));

CREATE TABLE defect_status_changes (
  id bigserial PRIMARY KEY,
  defect_id text NOT NULL REFERENCES defects (id) ON DELETE CASCADE,
  to_status text NOT NULL CHECK (to_status IN ('New', 'Open', 'In Progress', 'Resolved', 'Closed', 'Reopened')),
  changed_at timestamptz NOT NULL
);

CREATE INDEX defect_status_changes_defect_idx ON defect_status_changes (defect_id, changed_at DESC, id DESC);
CREATE INDEX defects_project_created_idx ON defects (project_id, created_at);

-- Backfill is approximate: only the creation and the current status are known for existing defects.
INSERT INTO defect_status_changes (defect_id, to_status, changed_at)
SELECT id, 'New', created_at FROM defects;

INSERT INTO defect_status_changes (defect_id, to_status, changed_at)
SELECT id, status, updated_at FROM defects WHERE status <> 'New';

CREATE FUNCTION record_defect_status_change() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO defect_status_changes (defect_id, to_status, changed_at)
    VALUES (NEW.id, NEW.status, NEW.created_at);
  ELSE
    INSERT INTO defect_status_changes (defect_id, to_status, changed_at)
    VALUES (NEW.id, NEW.status, now());
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER defects_record_insert_status
  AFTER INSERT ON defects
  FOR EACH ROW EXECUTE FUNCTION record_defect_status_change();

CREATE TRIGGER defects_record_status_change
  AFTER UPDATE OF status ON defects
  FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION record_defect_status_change();
