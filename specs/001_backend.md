# Description

Create a backend server to provide the statistic data. Use a lightweight data store as this may change. Provide a 
mechanism for loading in the data from the files in /data. Ignore data_by_year for now. This should be an incremental load. Provide
a way to clear out the database. This will feed a UI in the next step.

# Specifics

Deployment requirements
- Create a docker compose file to run the server
- Add standard gitignore
- Add ruff linting 
- There will also be a UI added, so section off the backend code accordingly
- Add pytest tests, verify 100% coverage
- Add readme on how to run locally, ruff, & pytest
- Use poetry for environment management

Tables (sqlite)
- park_description : unitcode, coordinate locations (from the metadata XML), region, state, etc
- metrics  : unitcode, metric
- metric_metadata : metric to metric description (from the metadata XML)

Tools (click)
- Utility CLI to load in the data
  - When loading, drop zeros as they mean the metric is not specified
- Utility CLI to delete the data

API (fastapi)
- get a list of parks
- get metrics for a park (optional filter by metric code)
- the metric_metadata should be inlined in the API response, not it's own endpoint

# Acceptance Criteria

- Ability to load in the Main_Data.csv, XML &  units.csv to the database
- GET endpoints to search for parks and then see metrics for a specific park
- Lint, test pass