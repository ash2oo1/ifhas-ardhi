/* افحص أرضي — the world's Earth-imaging satellites that matter for checking land: what each sees, since when,
   and how it reaches a plot here (inside the system / free, the team processes it / commercial order / military, not sold).
   Every row cites the page its numbers come from (checked December 2026). */
(function (w) {
  'use strict';
  var SRC = {
    pgc: ['Polar Geospatial Center — Vantor satellite constellation', 'https://www.pgc.umn.edu/guides/commercial-imagery/vantor-satellite-constellation/'],
    nse: ['New Space Economy — Earth observation satellites in 2026', 'https://newspaceeconomy.ca/2026/04/05/earth-observation-satellites-in-2026-free-data-commercial-operators-and-the-race-to-differentiate/'],
    vnt: ['Aviation Week — Vantor 20 cm and 40 cm lines (Apr 2026)', 'https://aviationweek.com/space/commercial-space/vantor-provide-20-cm-40-cm-imaging-new-satellite-lines'],
    pn: ['Airbus — Pléiades Neo', 'https://space-solutions.airbus.com/imagery/our-optical-and-radar-satellite-imagery/pleiades-neo/'],
    pnn: ['Airbus — Pléiades Neo Next launch early 2028 (Jan 2026)', 'https://www.airbus.com/en/newsroom/press-releases/2026-01-the-first-airbus-pleiades-neo-next-satellite-will-be-launched-early-2028'],
    pel: ['Planet — first light from Pelican-12 (Nov 2026)', 'https://www.morningstar.com/news/business-wire/20261104953655/planet-releases-first-light-from-pelican-12'],
    bsk: ['BlackSky — Gen-3', 'https://blacksky.com/gen-3/'],
    jl: ['New Space Economy — the Jilin-1 constellation (Mar 2026)', 'https://newspaceeconomy.ca/2026/03/20/the-jilin-1-constellation-chinas-commercial-eye-in-the-sky/'],
    svn: ['Apollo Mapping — SuperView Neo-1', 'https://apollomapping.com/superview-neo-1-satellite'],
    ct3: ['eoPortal — Cartosat-3', 'https://directory.eoportal.org/satellite-missions/cartosat-3'],
    k7: ['Geoimage — KOMPSAT-7 first images (Mar 2026)', 'https://geoimage.com.au/news/kompsat-7-first-images-revealed'],
    mbz: ['MBRSC — MBZ-SAT images (Jan 2026)', 'https://mediaoffice.ae/en/news/2026/january/14-01/mbrsc-releases-new-images-captured-by-mbz-sat'],
    edc: ['EarthDaily — constellation entering commercial operations (Jul 2026)', 'https://www.aap.com.au/aapreleases/globenewswire9759554/'],
    alb: ['Albedo — Clarity-1: what worked and where we go next (Jan 2026)', 'https://albedo.com/post/clarity-1-what-worked-and-where-we-go-next'],
    ice: ['ICEYE Gen5, 11 cm SAR (Nov 2026)', 'https://beinsure.com/news/spacetech-iceye-launches-gen5-sar-satellites/'],
    nisar: ['NASA Earthdata — NISAR L-band data released (Jul 2026)', 'https://www.earthdata.nasa.gov/news/nisar-l-band-data-released-expanding-record-surface-changes'],
    s5: ['ESA — Sentinel-5 debuts images of atmospheric gases (Nov 2025)', 'https://www.esa.int/Applications/Observing_the_Earth/Copernicus/Sentinel-5/Sentinel-5_debuts_images_of_atmospheric_gases'],
    ls10: ['USGS — Latest in Landsat, June 2026', 'https://www.usgs.gov/latest-landsat-newsletter/latest-landsat-june-2026'],
    isr: ['New Space Economy — US operational ISR satellites (Apr 2026)', 'https://newspaceeconomy.ca/2026/04/05/us-operational-isr-satellites-capabilities-architecture-and-counterspace-vulnerabilities/'],
    usgs: ['USGS EROS — declassified satellite imagery', 'https://www.usgs.gov/centers/eros/science/usgs-eros-archive-declassified-data-declassified-satellite-imagery-1']
  };
  /* access: in = inside the system now · free = free/open, processed by the team · buy = commercial order · arch = archive the team prepares · mil = military, not sold · plan = not launched yet */
  var ROWS = [
    // inside the system
    ['in', 'opt', 'Landsat 1–5 MSS', 'USGS / NASA', '1972–2013', '79 m', 'تاريخ الأرض: أقدم صور ملونة تقريبًا', 'Land history: the oldest near-colour images', 'nse'],
    ['in', 'opt', 'Landsat 4–9 (TM, ETM+, OLI)', 'USGS / NASA', '1982–', '30 m · 15 m pan · 100 m ' + 'thermal', 'تاريخ الأرض، النبات والمياه عبر 40 سنة، حرارة السطح', 'Land history, 40 years of greenness and water, surface heat', 'nse'],
    ['in', 'opt', 'Sentinel-2A / 2B', 'ESA / Copernicus', '2015–', '10 m', 'أحدث صورة كل 5 أيام تقريبًا، كشف التغيّر، الغطاء الأرضي', 'Latest image about every 5 days, change detection, land cover', 'nse'],
    ['in', 'opt', 'Vantor / Maxar · World Imagery Wayback', 'Esri', '2014–', '< 1 m', 'صور عالية الدقة مؤرشفة بالتاريخ', 'Dated high-resolution image releases', 'pgc'],
    ['in', 'atm', 'CAMS (Sentinel-5P, MODIS… assimilated)', 'ECMWF / Copernicus', '2022–', '0.4° (~45 km)', 'جودة الهواء سنة بسنة', 'Air quality year by year', 'nse'],
    // free, the team processes
    ['free', 'sar', 'Sentinel-1A / 1C / 1D', 'ESA / Copernicus', '2014–', '5 × 20 m', 'هبوط الأرض بالمليمتر (InSAR)، الغمر عبر الغيوم', 'Millimetre ground subsidence (InSAR), flooding through cloud', 'nse'],
    ['free', 'sar', 'NISAR (L-band)', 'NASA / ISRO', '2026–', 'L-band', 'هبوط الأرض والتربة والنبات؛ بياناته مجانية منذ يوليو 2026', 'Subsidence, soil and vegetation; free since July 2026', 'nisar'],
    ['free', 'atm', 'Sentinel-5P (TROPOMI)', 'ESA / Copernicus', '2017–', '3.5 × 5.5 km', 'غازات التلوث يوميًا: NO₂ وSO₂ وCO والميثان', 'Daily pollution gases: NO₂, SO₂, CO, methane', 'nse'],
    ['free', 'atm', 'Sentinel-5 (MetOp-SG A1)', 'ESA / EUMETSAT', '2025–', '—', 'الجيل التالي لقياس الغازات والغبار (قيد التشغيل التجريبي)', 'Next generation of gas and aerosol monitoring (commissioning)', 's5'],
    ['free', 'opt', 'Sentinel-3A / 3B', 'ESA / Copernicus', '2016–', '300 m', 'حرارة السطح والنبات على نطاق إقليمي', 'Regional surface temperature and vegetation', 'nse'],
    ['free', 'opt', 'MODIS (Terra, Aqua)', 'NASA', '1999–', '250 m – 1 km', 'الغبار والحرائق والنبات يوميًا', 'Daily dust, fires and vegetation', 'nse'],
    ['free', 'opt', 'VIIRS (Suomi NPP, NOAA-20, NOAA-21)', 'NOAA / NASA', '—', '375 m', 'أضواء الليل، شعلات الغاز، الحرائق', 'Night lights, gas flares, fires', 'nse'],
    ['free', 'sar', 'ALOS-2 PALSAR-2', 'JAXA', '2014–', '1–3 m', 'رادار L-band (الوصول بطلب)', 'L-band radar (access on proposal)', 'nse'],
    // commercial, ordered through the team
    ['buy', 'opt', 'WorldView Legion (6)', 'Vantor', '2024–', '30–34 cm', 'حتى 15 زيارة يوميًا في بعض المناطق', 'Up to 15 revisits a day in some places', 'pgc'],
    ['buy', 'opt', 'WorldView-3', 'Vantor', '2014–', '31 cm', 'حزم SWIR للمعادن والتربة', 'SWIR bands for minerals and soils', 'pgc'],
    ['buy', 'opt', 'WorldView-2', 'Vantor', '2009–', '46 cm', 'أرشيف واسع منذ 2009', 'Large archive since 2009', 'pgc'],
    ['buy', 'opt', 'GeoEye-1', 'Vantor', '2008–', '41 cm', 'أرشيف منذ 2008', 'Archive since 2008', 'pgc'],
    ['buy', 'opt', 'WorldView-1', 'Vantor', '2007–', '50 cm', 'أبيض وأسود', 'Panchromatic only', 'pgc'],
    ['buy', 'opt', 'WorldView-4 (أرشيف)', 'Vantor', '2016–2019', '31 cm', 'أرشيف فقط', 'Archive only', 'pgc'],
    ['buy', 'opt', 'QuickBird (أرشيف)', 'Vantor', '…–2014', '55–61 cm', 'أرشيف فقط', 'Archive only', 'pgc'],
    ['buy', 'opt', 'IKONOS (أرشيف)', 'Vantor', '1999–2015', '82 cm', 'أقدم صور تجارية دون المتر', 'The oldest sub-metre commercial images', 'pgc'],
    ['buy', 'opt', 'Pléiades Neo 3 / 4', 'Airbus', '2021–', '30 cm', 'مرتان يوميًا تقريبًا', 'About two revisits a day', 'pn'],
    ['buy', 'opt', 'Pelican', 'Planet', '2023–', '50 cm → 30 cm', 'Pelican-12 أول أقمارها بقدرة 30 سم (أكتوبر 2026)', 'Pelican-12 is its first 30 cm-capable satellite (Oct 2026)', 'pel'],
    ['buy', 'opt', 'SkySat (19)', 'Planet', '—', '50 cm', 'عدة زيارات يوميًا وفيديو', 'Several revisits a day, video', 'nse'],
    ['buy', 'opt', 'PlanetScope (200+)', 'Planet', '—', '3–5 m', 'تغطية يومية للعالم كله', 'Daily global coverage', 'nse'],
    ['buy', 'opt', 'BlackSky Gen-3', 'BlackSky', '—', '35 cm', 'تسليم سريع خلال ساعة تقريبًا', 'Fast delivery, about an hour', 'bsk'],
    ['buy', 'opt', 'SuperView Neo', 'SpaceWill (China)', '2022–', '30 cm', '', '', 'svn'],
    ['buy', 'opt', 'Jilin-1 (~117)', 'Chang Guang (China)', '2015–', '< 50 cm – 75 cm', 'أكبر كوكبة تجارية صينية، 23–25 زيارة يوميًا نظريًا', 'Largest Chinese commercial fleet, 23–25 revisits a day in theory', 'jl'],
    ['buy', 'opt', 'Cartosat-3', 'ISRO (India)', '2019–', '25 cm', '', '', 'ct3'],
    ['buy', 'opt', 'KOMPSAT-7', 'KASA (Korea)', '2025–', '30 cm', 'أولى صوره نُشرت في مارس 2026', 'First images published March 2026', 'k7'],
    ['buy', 'opt', 'Satellogic', 'Satellogic', '—', '70 cm', 'بعضها فائق الطيفية', 'Some hyperspectral', 'nse'],
    ['buy', 'opt', 'EarthDaily (8)', 'EarthDaily', '2026–', '22 bands', 'تغطية يومية للأرض بجودة علمية', 'Daily science-grade global land coverage', 'edc'],
    ['buy', 'opt', 'MBZ-SAT', 'MBRSC (UAE)', '2025–', '—', 'أدق قمر عربي للتصوير', 'The most detailed Arab imaging satellite', 'mbz'],
    ['buy', 'sar', 'ICEYE Gen4 / Gen5', 'ICEYE', '—', '16 cm (11 cm gov.)', 'رادار عبر الغيوم ليلًا ونهارًا', 'Radar through cloud, day and night', 'ice'],
    ['buy', 'sar', 'Umbra', 'Umbra', '2023–', '16 cm', 'رادار X-band', 'X-band radar', 'nse'],
    ['buy', 'sar', 'Capella', 'Capella Space', '—', '~50 cm', 'رادار X-band', 'X-band radar', 'nse'],
    ['buy', 'hyp', 'Pixxel', 'Pixxel (India)', '2023–', '—', 'مئات الحزم الطيفية: معادن، أملاح، تلوث', 'Hundreds of bands: minerals, salts, pollution', 'nse'],
    ['buy', 'atm', 'GHGSat', 'GHGSat', '—', '~25 m', 'كشف تسرب الميثان من المنشآت', 'Methane leaks from facilities', 'nse'],
    // declassified archives the team prepares
    ['arch', 'opt', 'CORONA KH-1 … KH-4B', 'NRO → USGS', '1960–1972', '1.8–12 m', 'أفلام تجسس رفعت عنها السرية', 'Declassified reconnaissance film', 'usgs'],
    ['arch', 'opt', 'GAMBIT KH-7', 'NRO → USGS', '1963–1967', '0.6–1.2 m', '', '', 'usgs'],
    ['arch', 'opt', 'HEXAGON KH-9', 'NRO → USGS', '1971–1984', '0.6–9 m', '', '', 'usgs'],
    // military — not sold, listed for completeness
    ['mil', 'opt', 'KH-11 (Evolved Enhanced CRYSTAL)', 'NRO (USA)', '—', '~10–15 cm ' + '(نظري / theoretical)', 'سرية؛ لا تُباع صوره', 'Classified; images not sold', 'isr'],
    ['mil', 'sar', 'TOPAZ', 'NRO (USA)', '—', '—', 'رادار سري', 'Classified radar', 'isr'],
    ['mil', 'opt', 'NRO proliferated constellation', 'NRO (USA)', '—', '—', 'كوكبة سرية في مدار منخفض', 'Classified low-orbit constellation', 'isr'],
    // coming
    ['plan', 'opt', 'Pléiades Neo Next', 'Airbus', '2028', '20 cm', 'الإطلاق مطلع 2028', 'Launch early 2028', 'pnn'],
    ['plan', 'opt', 'Vantor 20 cm / 40 cm (Pulse)', 'Vantor', '2027 / 2029', '20 cm · 40 cm', '', '', 'vnt'],
    ['plan', 'opt', 'Albedo (VLEO)', 'Albedo', '—', '10 cm', 'فقد الاتصال بقمرها الأول Clarity-1؛ قمر جديد قيد التطوير', 'Lost contact with Clarity-1; a new satellite is in development', 'alb'],
    ['plan', 'opt', 'Landsat 10', 'USGS / NASA', '2031', '26 bands', '', '', 'ls10']
  ];
  var ACC = { in: ['داخل النظام الآن', 'Inside the system now', 'ok'], free: ['مجاني، يعالجه الفريق', 'Free, processed by the team', 'info'], buy: ['تجاري، بطلب مدفوع', 'Commercial, paid order', 'warn'], arch: ['أرشيف يجهزه الفريق', 'Archive prepared by the team', 'info'], mil: ['عسكري، غير متاح', 'Military, not available', 'bad'], plan: ['لم يُطلق بعد', 'Not launched yet', 'idle'] };
  var TYP = { opt: ['بصري', 'Optical'], sar: ['رادار', 'Radar'], atm: ['غلاف جوي', 'Atmosphere'], hyp: ['فائق الطيفية', 'Hyperspectral'] };
  w.SATS = { SRC: SRC, ROWS: ROWS, ACC: ACC, TYP: TYP };
})(window);
