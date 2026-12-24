// Wording for the Dictionary panel. Figures on the Documentation
// page itself are calculated in scripts/build_dashboard_results.py.
// units: how things are measured, as [unit, full name, definition, example].
// terms: words used on the dashboard, A to Z, as [term, unit, definition].
window.DOCS = {
  units: [
    ['kbd', 'Thousand barrels a day', 'How fast oil is produced, moved or refined.', '1,000 kbd is 1 million barrels a day'],
    ['bbl', 'Barrel', 'The standard measure of oil.', '1 barrel is 42 US gallons, or about 159 litres'],
    ['mmscfd', 'Million standard cubic feet a day', 'How fast gas is produced or used. "MM" means million. "Standard" means at a fixed temperature and pressure.', '1,000 mmscfd is 1 billion cubic feet a day, or about 28 million cubic metres'],
    ['bcf', 'Billion cubic feet', 'An amount of gas over a whole month or year, not per day.', '8,000 mmscfd for 31 days is 248 bcf'],
    ['US$/bbl', 'US dollars a barrel', 'The price of crude oil.', 'At 70 US$/bbl, 1,000 barrels cost $70,000'],
    ['US$bn', 'Billion US dollars', 'The value of exports over a whole period, not per day.', '$1bn is $1,000 million'],
    ['%', 'Per cent', 'A share of a total, or a change compared with an earlier period.', 'From 200 to 220 is up 10%'],
    ['pp', 'Percentage points', 'The difference between two percentages.', 'From 7% to 8% is up 1 pp'],
    ['bpd', 'Barrels a day', 'Used for oil in news articles.', '1,000 bpd is 1 kbd'],
    ['mbpd', 'Million barrels a day', 'Used for oil in Nigerian news articles.', '1.5 mbpd is 1,500 kbd'],
    ['bcf/d', 'Billion cubic feet a day', 'Used for gas in news articles. Also written bscf/d.', '7.5 bcf/d is 7,500 mmscfd'],
  ],
  terms: [
    ['3-month average', 'kbd', 'The average of a month and the two before it. It smooths out months when a cargo leaves just before or after month end.'],
    ['Associated gas', 'mmscfd', 'Gas that comes up with crude oil.'],
    ['Average price', 'US$/bbl', 'Export value divided by the barrels exported, so months with more exports count for more.'],
    ['Blended condensate', 'kbd', 'Condensate is a very light oil that comes up with gas. Blended means it is mixed into crude oil and sold as part of it. The dashboard still counts it separately from crude oil.'],
    ['Bonny Light price', 'US$/bbl', 'The price of Nigeria’s main reference crude oil, averaged over the month.'],
    ['Condensate', 'kbd', 'A very light oil that comes up with gas. Deep underground it is a gas itself, and it turns to liquid as it rises and cools. It is counted separately from crude oil, as blended or unblended.'],
    ['Crude exports', 'kbd', 'Crude oil shipped out of Nigeria.'],
    ['Crude imports', 'kbd', 'Crude oil brought into Nigeria.'],
    ['Crude oil', 'kbd', 'Unrefined oil as it comes from the well. Condensate, a much lighter oil, is counted separately.'],
    ['Domestic sales', 'mmscfd', 'Gas sold inside Nigeria, such as to power stations and industry.'],
    ['Export value', 'US$bn', 'Crude exports multiplied by the Bonny Light price. An estimate, not government revenue.'],
    ['Field use', 'mmscfd', 'Gas used where it is produced: as fuel, to lift oil, or put back underground to keep up pressure.'],
    ['Flared', 'mmscfd', 'Gas burned off at the site and not used.'],
    ['Flared share', '%', 'Gas flared as a share of gas output.'],
    ['Gas exports', 'mmscfd', 'Gas sold abroad, mostly as liquefied natural gas.'],
    ['Gas output', 'mmscfd', 'All gas produced, before any is used, sold or flared.'],
    ['Non-associated gas', 'mmscfd', 'Gas from fields that mainly produce gas.'],
    ['Refinery intake', 'kbd', 'Crude oil taken in by refineries in Nigeria, whether local or imported.'],
    ['Shrinkage', 'mmscfd', 'Volume lost when liquids are taken out of the gas.'],
    ['Terminal', '', 'Where crude oil is gathered, stored and loaded onto ships.'],
    ['Total liquids', 'kbd', 'All the oil produced: crude oil plus condensate, a much lighter oil, both blended and unblended.'],
    ['Unblended condensate', 'kbd', 'Condensate is a very light oil that comes up with gas. Unblended means it is not mixed into crude oil, and is stored and sold as its own product.'],
  ],
};
