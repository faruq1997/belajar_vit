// Discover candidate Commons images per topic, with license metadata.
const queries = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['tabby cat portrait', 'zebra standing', 'golden retriever dog', 'espresso cup', 'sunflower head', 'sports car side view'];

for (const q of queries) {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'query',
    format: 'json',
    generator: 'search',
    gsrsearch: `filetype:bitmap ${q}`,
    gsrnamespace: '6',
    gsrlimit: '8',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata|size',
    iiurlwidth: '640'
  });
  const data = await (await fetch(url, { headers: { 'User-Agent': 'vit-explainer/0.1 (teaching demo)' } })).json();
  console.log(`\n## ${q}`);
  for (const page of Object.values(data.query?.pages ?? {})) {
    const info = page.imageinfo?.[0];
    if (!info) continue;
    const md = info.extmetadata ?? {};
    const lic = md.LicenseShortName?.value ?? '?';
    const artist = (md.Artist?.value ?? '?').replace(/<[^>]+>/g, '').slice(0, 40);
    console.log(`${page.title} | ${lic} | ${artist} | ${info.width}x${info.height} | ${info.thumburl}`);
  }
}
