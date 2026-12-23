// Wording for the units and measurements panel. Figures on the Documentation
// page itself are calculated in scripts/build_dashboard_results.py.
// units: how things are measured, as [term, full name, meaning, example].
// measurements: what is measured, in groups, as [term, unit, meaning].
window.DOCS = {
  units: [
    ['kbd', 'Thousand barrels a day', 'How fast oil is produced, moved or refined.', '1,000 kbd is 1 million barrels a day'],
    ['bbl', 'Barrel', 'The standard measure of oil.', '1 barrel is 42 US gallons, or about 159 litres'],
    ['mmscfd', 'Million standard cubic feet a day', 'How fast gas is produced or used. "Standard" means measured at a fixed temperature and pressure, because gas expands and shrinks. "MM" means million.', '1,000 mmscfd is 1 billion cubic feet a day, or about 28 million cubic metres'],
    ['US$/bbl', 'US dollars a barrel', 'The price of crude oil.', 'At 70 US$/bbl, 1,000 barrels cost $70,000'],
    ['US$bn', 'Billion US dollars', 'The value of exports over a whole period, not per day.', '$1bn is $1,000 million'],
    ['%', 'Per cent', 'A share of a total, or a change compared with an earlier period.', 'From 200 to 220 is up 10%'],
    ['pp', 'Percentage points', 'The difference between two percentages.', 'From 7% to 8% is up 1 pp'],
    ['bpd', 'Barrels a day', 'How fast oil is produced, as written in news articles.', '1,000 bpd is 1 kbd'],
    ['mbpd', 'Million barrels a day', 'How fast oil is produced, as written in Nigerian news articles.', '1.5 mbpd is 1,500 kbd'],
    ['bcf/d', 'Billion cubic feet a day', 'How fast gas is produced or used, as written in news articles. Also written bscf/d, where the "s" is for "standard".', '7.5 bcf/d is 7,500 mmscfd'],
  ],
  measurements: {
    Oil: [
      ['Crude oil', 'kbd', 'Unrefined oil as it comes from the well. Condensate is counted separately.'],
      ['Condensate', 'kbd', 'A very light oil that turns from gas to liquid as it reaches the surface.'],
      ['Unblended condensate', 'kbd', 'Condensate kept separate from crude oil.'],
      ['Blended condensate', 'kbd', 'Condensate mixed into a crude oil stream.'],
      ['Total liquids', 'kbd', 'Crude oil and all condensate added together.'],
      ['Crude exports', 'kbd', 'Crude oil shipped out of Nigeria.'],
      ['3-month average', 'kbd', 'The average of a month and the two before it. It smooths out months when a cargo leaves just before or after month end.'],
      ['Refinery intake', 'kbd', 'Crude oil taken in by refineries in Nigeria, whether local or imported.'],
      ['Crude imports', 'kbd', 'Crude oil brought into Nigeria.'],
      ['Terminal', '', 'Where crude oil is gathered, stored and loaded onto ships.'],
    ],
    Gas: [
      ['Gas output', 'mmscfd', 'All gas produced, before any is used, sold or flared.'],
      ['Associated gas', 'mmscfd', 'Gas that comes up with crude oil.'],
      ['Non-associated gas', 'mmscfd', 'Gas from fields that mainly produce gas.'],
      ['Gas exports', 'mmscfd', 'Gas sold abroad, mostly as liquefied natural gas.'],
      ['Domestic sales', 'mmscfd', 'Gas sold inside Nigeria, such as to power stations and industry.'],
      ['Field use', 'mmscfd', 'Gas used where it is produced: as fuel, to lift oil, or put back underground to keep up pressure.'],
      ['Flared', 'mmscfd', 'Gas burned off at the site and not used.'],
      ['Flared share', '%', 'Gas flared as a share of gas output.'],
      ['Shrinkage', 'mmscfd', 'Volume lost when liquids are taken out of the gas.'],
    ],
    Fiscal: [
      ['Bonny Light price', 'US$/bbl', 'The price of Nigeria’s main reference crude oil, averaged over the month.'],
      ['Export value', 'US$bn', 'Crude exports multiplied by the Bonny Light price. An estimate, not government revenue.'],
      ['Average price', 'US$/bbl', 'Export value divided by the barrels exported, so months with more exports count for more.'],
    ],
  },
};
