# RRI MVP acceptance checklist

## Data workflow
- [ ] Create a client with required legal name.
- [ ] Create a facility linked to an existing client.
- [ ] Create remote, assisted and onsite inspection records.
- [ ] Update inspection status and assigned technician.
- [ ] Save checklist status and notes.
- [ ] Upload a supported image; verify compression and module/category metadata.
- [ ] Record an observation and manually selected severity.
- [ ] Record a measurement with unit and method/instrument.
- [ ] Search and open an inspection from the technical queue.
- [ ] Print a draft report and verify warning language.
- [ ] Export JSON, clear browser storage, then import the JSON.

## Safety and data handling
- [ ] Confirm the local-mode banner is visible.
- [ ] Confirm no status automatically implies conformity.
- [ ] Confirm no numeric structural threshold is hard-coded.
- [ ] Confirm the report labels itself as a draft, not a certificate.
- [ ] Before production, run tenant isolation tests and private Storage policy tests.
