/* افحص أرضي — the satellites and space data the system actually measures with. Each is free, and its licence allows
   use in a paid service with attribution. Every row cites the pages its facts and licence come from (checked December 2026). */
(function (w) {
  'use strict';
  var SRC = {
    nse: ['New Space Economy — Earth observation satellites in 2026', 'https://newspaceeconomy.ca/2026/04/05/earth-observation-satellites-in-2026-free-data-commercial-operators-and-the-race-to-differentiate/'],
    lsl: ['USGS — Are there any restrictions on the use or redistribution of Landsat data?', 'https://www.usgs.gov/faqs/are-there-any-restrictions-use-or-redistribution-landsat-data'],
    cop: ['Copernicus Sentinel data licence', 'https://ads.atmosphere.copernicus.eu/licences/ec-sentinel'],
    dem: ['Copernicus WorldDEM-30 licence', 'https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf'],
    gsw: ['JRC Global Surface Water — terms of use', 'https://developers.google.com/earth-engine/datasets/catalog/JRC_GSW1_4_GlobalSurfaceWater'],
    iol: ['10 m Annual Land Use Land Cover — licence CC BY 4.0', 'https://registry.opendata.aws/io-lulc/'],
    esri: ['ArcGIS Location Platform — pricing (2 million free basemap tiles)', 'https://location.arcgis.com/pricing/'],
    dcl: ['USGS EROS — declassified satellite imagery (public domain)', 'https://www.usgs.gov/centers/eros/science/usgs-eros-archive-declassified-data-declassified-satellite-imagery-1'],
    pwr: ['NASA POWER — Registry of Open Data (CC BY 4.0)', 'https://registry.opendata.aws/nasa-power/'],
    pgc: ['Polar Geospatial Center — Vantor satellite constellation', 'https://www.pgc.umn.edu/guides/commercial-imagery/vantor-satellite-constellation/']
  };
  var LIC = {
    pd: ['بلا قيود على الاستخدام أو إعادة التوزيع، مع ذكر المصدر', 'No restrictions on use or redistribution; credit the source'],
    cop: ['مجاني وكامل ومفتوح، ويُسمح بالتوزيع والتعديل؛ يُذكر «Copernicus Sentinel data»', 'Free, full and open; distribution and modification allowed; credit «Copernicus Sentinel data»'],
    dem: ['مجاني، ولا يقتصر على الاستخدام غير التجاري؛ مع نص النسبة المحدد', 'Free of charge, not limited to non-commercial use; with the set credit notice'],
    gsw: ['مجاني دون قيود على الاستخدام؛ يُذكر المصدر', 'Free of charge, without restriction of use; credit the source'],
    ccby: ['CC BY 4.0: يُسمح بالاستخدام التجاري مع ذكر المصدر', 'CC BY 4.0: commercial use allowed with attribution'],
    esri: ['للاستخدام التجاري يلزم مفتاح ArcGIS Location Platform؛ مجاني حتى 2 مليون بلاطة', 'Commercial use needs an ArcGIS Location Platform key; free up to 2 million tiles'],
    dcl: ['ملكية عامة؛ الملفات الممسوحة مجانية، والمسح عند الطلب 30 دولارًا للإطار', 'Public domain; existing scans are free, on-demand scans cost $30 a frame']
  };
  /* access: in = inside the system now · team = free, the team processes or prepares it · key = needs a free key */
  var ROWS = [
    ['in', 'opt', 'Landsat 1–5 MSS', 'USGS / NASA', '1972–2013', '79 m', 'تاريخ الأرض: أقدم صور ملونة تقريبًا', 'Land history: the oldest near-colour images', 'nse', LIC.pd, 'lsl'],
    ['in', 'opt', 'Landsat 4–9 (TM, ETM+, OLI, TIRS)', 'USGS / NASA', '1982–', '30 m · 100 m thermal', 'تاريخ الأرض، والنبات والمياه عبر 40 سنة، وحرارة السطح', 'Land history, 40 years of greenness and water, surface heat', 'nse', LIC.pd, 'lsl'],
    ['in', 'opt', 'Sentinel-2A / 2B', 'ESA / Copernicus', '2015–', '10 m', 'أحدث صورة كل 5 أيام تقريبًا، وكشف التغيّر، والمراقبة اليومية', 'Latest image about every 5 days, change detection, daily monitoring', 'nse', LIC.cop, 'cop'],
    ['in', 'opt', 'Land cover 10 m (from Sentinel-2)', 'Impact Observatory / Esri', '2017–2023', '10 m', 'غطاء الأرض كل سنة، ونمو العمران، وزحف الرمال', 'Land cover each year, urban growth, sand encroachment', 'iol', LIC.ccby, 'iol'],
    ['in', 'opt', 'JRC Global Surface Water (from Landsat)', 'EC Joint Research Centre', '1984–2021', '30 m', 'هل غمرت المياه القطعة يومًا', 'Whether water ever covered the plot', 'gsw', LIC.gsw, 'gsw'],
    ['in', 'dem', 'Copernicus DEM GLO-30 (TanDEM-X)', 'DLR / Airbus / ESA', '—', '30 m', 'التضاريس، وتجمّع المياه، ومسارات السيول والوديان', 'Terrain, ponding, flash-flood paths and wadis', 'dem', LIC.dem, 'dem'],
    ['in', 'clim', 'NASA POWER', 'NASA', '—', '—', 'الإشعاع الشمسي، والحرارة، والرياح السائدة، ورطوبة التربة', 'Solar radiation, heat, prevailing wind, soil wetness', 'pwr', LIC.ccby, 'pwr'],
    ['key', 'opt', 'World Imagery + Wayback (Vantor / Maxar…)', 'Esri', '2014–', '< 1 m', 'الخريطة الفضائية والصور المؤرشفة بالتاريخ', 'The satellite basemap and dated image releases', 'pgc', LIC.esri, 'esri'],
    ['team', 'sar', 'Sentinel-1 (InSAR)', 'ESA / Copernicus', '2014–', '5 × 20 m', 'هبوط الأرض بالمليمتر، يعالجه الفريق عند الطلب', 'Millimetre ground subsidence, processed by the team on request', 'nse', LIC.cop, 'cop'],
    ['team', 'opt', 'CORONA · GAMBIT · HEXAGON', 'NRO → USGS', '1960–1984', '0.6–12 m', 'صور 1960–1984 يرجعها الفريق جغرافيًا', '1960–1984 images georeferenced by the team', 'dcl', LIC.dcl, 'dcl']
  ];
  var ACC = { in: ['داخل النظام الآن', 'Inside the system now', 'ok'], key: ['يحتاج مفتاحًا مجانيًا', 'Needs a free key', 'warn'], team: ['مجاني، يجهزه الفريق', 'Free, prepared by the team', 'info'] };
  var TYP = { opt: ['بصري', 'Optical'], sar: ['رادار', 'Radar'], dem: ['ارتفاعات', 'Elevation'], clim: ['مناخ', 'Climate'] };
  w.SATS = { SRC: SRC, ROWS: ROWS, ACC: ACC, TYP: TYP };
})(window);
