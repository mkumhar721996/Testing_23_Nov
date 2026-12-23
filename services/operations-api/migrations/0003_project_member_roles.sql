-- Existing members get the least-privileged role, so nobody gains report access by accident.
ALTER TABLE project_members
  ADD COLUMN role text NOT NULL DEFAULT 'Developer'
  CHECK (role IN ('Project admin', 'Triager/QA', 'Developer', 'Reporter'));
