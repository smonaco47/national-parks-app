# Description

Create a frontend for the National Parks Statistic Explorer.

I want to have three views. 

1 - Show a list of all of the parks and all search criteria
2 - If a park is selected, then show a detail page for the park. 
3 - Map view of all parks

# Specifics

Deployment requirements
- Add to the docker compose
- Add standard linting
- Add unit tests

I have no preference on specific tools. They must be actively maintained and the site must look modern.
It should have a pop of color, maybe some forest green.
Display & select by human-readable name whenever possible, not code. State codes are the exception.

Search page
- Allow searching by the park full name (contains search) (fall back to name then unit code)
- Allow filtering by state, designation_name, region_name
- Allow sorting by total visits in 2024, if there is no 2024 data show "-" in the table
  - For the backend change for this, allow specifying a specific year like any other filter criteria, but don't allow changing on UI
- Paginate the responses

Detail page
- Show all of the information stored about a park
- Show the location of the park on a map using coordinates
- Show a chart with the Total visits metric. Allow adding all other metrics to the chart as well. They should have independent y axis labels. 
- Allow selecting windows of time for the data (1 year, 5 years, etc)
- Only show metrics that actually have data for selection

Map view
- Show all parks as markers and allow jumping to detail view
- Allow selecting a designation_name & metric, and it should color the map in a heatmap

# Acceptance Criteria

- Search page, detail page are functional
- Linting and tests pass
- 100% coverage is not required

You may need to update the API to support the UI. That's ok. But ensure that tests & linting pass.
