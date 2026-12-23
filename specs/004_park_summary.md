# Description

Add a page which helps to visualize which parks are active (reporting metrics) and which are no longer reporting metrics. 
Also show which parks are new.

I want to be able to understand which parks are still active and which are no longer reporting data.

# Specifics

Add a new page next to the Data Quality tab. 

## New parks
I want to be able to see new parks or new metrics for a park in the latest year. Do not count a park as new if it previously reported the metric. 
If the park previously reported another metric, then it should be clear which metric is new.

## Stale parks
I want to see parks which are no longer reporting information. This could be a data problem that I would need to go and get more data.
Show parks for all time which are no longer reporting any data in the current latest year. This should be limited to parks where all metrics are 
no longer reporting. If a park has any non-zero metric in the latest year, then it is not stale.

Sort by year last reported, descending

Show the last year it was present and the metrics reported.

## Unreported parks
If a park has no data, it should be shown in the unreported park section. List the park name and type.

# Acceptance Criteria

- If the latest year is the park's first year reporting data, then it should show as a new park.
- If the park is now reporting a metric that was never reported before for that park, then show the new metric for the park.
- If the park previously reported data, but is no longer reporting data, then it should go to the stale park section.
- If a park stopped reporting metrics for a year, then came back, it should not be shown as new.
- If a park has no data, then it should go in the "no data" section
- All other parks should be shown as active.
# Addendum: decisions made while building

- "Latest year" is the newest year in the data (2024 at present), not the calendar year. A park is reporting in a
  year when it has any non-zero value in any month of that year.
- A park is new when its first year with data is the latest year. It is listed once, with the metrics it started
  with, and not again under new metrics.
- A park that reported before gets a "new metric" entry for each metric whose first non-zero year is the latest
  year. A metric that returns after a gap is not new. A park listed under new metrics is also an active park.
- A park is stale when its last year with data is before the latest year. The page shows that year and the metrics it
  reported in that year, newest year first, then by name. A park that dropped some metrics but still reports
  others is active, so dropped metrics are not shown anywhere.
- Parks with no data at all are listed as "Never reported", with the park name and type.
- Active parks are everything else and are shown in a collapsed list with the number of metrics each reports.
- The page ("Park Summary") sits next to the Data Quality tab and can be filtered by park name and park type, which
  apply to every section. The data comes from `GET /parks/summary`, worked out on each request, with nothing stored.
- Result on the real data (latest year 2024): 4 new parks, 2 parks with new metrics (ARCH and NATR), 6 stale parks
  (last reported 1981 to 2003), 394 active and 500 that never reported.
