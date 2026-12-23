# Description

As a data engineer, I want to make sure that the data that's flowing into the system is correct. Over time,
the counting methods have changed, so sharp changes in usages could be real or a testing anomaly. I want a 
dashboard so that I can review the data and see if there's any anomalies. Then, I can use that to investigate.

Post-investigation, I want to be able to flag the reason for the change. This reason should show up on the 
chart so that users can appropriately look at the data. 

# Specifics

Add a new page to the UI. This should be a tab on the right side of the header. 

Although the data is given monthly, there are general monthly swings due to weather. Look at the past year
rather than monthly when detecting anomalies.

Ignore metrics with an annual sum less than 1,000.

Scenarios to flag: 
- Find years where the rolling average for a metric has changed significantly (yearly sum is a 25% change from 3-year average)
    - A spike is not flagged if any of the three calendar years before it has no data, because a year after a
    missing year looks like a spike only because of the gap. Drops are still compared with the previous three
    reported years.
- Find years where data has a gap - the metric was previously given then a future month has the data again. Flag the year that 
  has a gap in data. Make sure to handle January & December properly.
- Find years where a metric has gone completely missing for the entirety of the year.
A single year should only be flagged for one reason.

Backend: 
- Create a table to store the anomalies and their resolutions. This table should be cleared if the clear CLI is run
    - Fields: park, year, metric, date_created, type("drop", "spike", "gap"), date_updated, resolution (category - data computation change, park closure,
        weather/disaster, data error, correct), and then an optional free-text field describing the reason.

Frontend: 
- Display the years that are noted above
- Show the raw data for the metric
- Allow for the user to mark the anomaly as resolved with a reason, or as true data
- Show the reason on the chart page, show no indicator if marked as correct
- If an anomaly is not yet resolved, show that the quality of the data is under review.
- Previously resolved resolutions can be revisited and edited
- Allow filtering by the park type and park name
- Allow sorting by severity of drop/spike

For now, we will not add authentication. This will come later.

# Acceptance Criteria

- Anomalies are shown to the user for resolution
- Resolution reasons are shown to the end user

Anomalies:
- If a month has a metric, the next month has no metric, and the third month has the metric again, the year will be flagged
- Calculate the yearly sum of each metric, then compare to the previous three years. If the change is 25%, then the year will be flagged
- Flag if a metric was dropped for an entire year

Run the processing on load.

# Addendum: adjustments after running against the real data

With the rules above, the real data (1979-2024) produced 31,432 anomalies across 394 parks (13,032 gaps,
10,833 spikes, 7,134 drops, 433 missing years), which is too many to review. These adjustments replace the
numbers and rules above where they differ:

- Ignore metrics with an annual sum less than 25,000 (was 1,000).
- A spike or drop is a 40% change from the 3-year average (was 25%).
- A missing month is only a gap if the neighbouring years (the year before and the year after, where they have
  data) both report that month. A month the neighbours are also missing is a seasonal closure, such as a park
  whose overnight stays are only reported May to October, and is not flagged. Measuring gaps across the whole
  series flagged every winter of such a park.

Result on the same data: 8,925 anomalies (4,472 spikes, 2,506 drops, 1,835 gaps, 112 missing years). Gaps went
from 4,120 to 1,835, and Acadia from a gap for nearly every winter to 7. Fewer years are gaps, so some now show as
spikes or drops instead, since a year is only flagged once.

Decisions made while building, where the spec was silent:
- A year is flagged once, with this precedence: missing, then gap, then spike/drop. Types are
  `drop`, `spike`, `gap` and `missing` (a metric with no data at all for the year).
- The 3-year average uses the previous three *reported* years. Years with fewer than three earlier
  reported years are skipped, and so are years where both the year and its baseline are under the floor.
- Only the first year of a run of missing years is flagged, and only when the last reported year before it was
  at or above the floor. Years before a metric's first report are not missing.
- Anomalies are detected when the `load` CLI runs. A reload adds new anomalies and removes open ones that are no
  longer detected, but never removes one that has been resolved. `clear` deletes the whole table, resolutions
  included.
- The table key is (park, year, metric). An anomaly with no resolution has not been reviewed yet. The reason is
  optional for every category.
- "Data quality is under review" shows on a park's page while any of its anomalies has no resolution. The chart
  shades flagged years (amber while under review, red once resolved) and lists the reasons under the chart.
  Years resolved as "correct" show nothing.
- Resolving needs `PUT /anomalies/{unit_code}/{metric}/{year}`, so CORS now allows PUT. There is still no
  authentication.

# Addendum 2: a higher spike/drop threshold and a park name filter

- A spike or drop is now a 75% change from the 3-year average (was 40% in the first addendum). A change of exactly
  75% counts. This replaces the 40% above.
- Result on the real data: 4,352 anomalies across 323 parks (1,835 gaps, 1,824 spikes, 581 drops, 112 missing
  years). The 40% threshold gave 8,925 across 368 parks. The gap and missing counts are unchanged, because the
  threshold only applies to spikes and drops.
- The Data Quality page can be filtered by park name, as well as by status, park type, anomaly type and metric.
  The search is a case-insensitive "contains" match on the park's full name, else its name, else its unit code, and
  waits for a short pause in typing before searching. The API takes it as `q` on `GET /anomalies`.
