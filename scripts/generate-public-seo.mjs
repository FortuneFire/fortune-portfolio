import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

import { deleteApp, initializeApp } from 'firebase/app';
import { collection, getDocs, getFirestore, query, where } from 'firebase/firestore';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(scriptDirectory, '..');
const outputDirectory = resolve(repositoryRoot, 'dist', 'fortune-portfolio');
const siteUrl = 'https://fortune-portfolio-b56b3.web.app';
const staticPages = [
  { path: '/', priority: '1.0' },
  { path: '/about', priority: '0.8' },
  { path: '/portfolio', priority: '0.9' },
  { path: '/contact', priority: '0.7' }
];

const escapeXml = value => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&apos;');

function formatLastModified(timestamp) {
  if (!timestamp || typeof timestamp.toDate !== 'function') return undefined;
  try {
    const date = timestamp.toDate();
    if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return undefined;
    return date.toISOString().slice(0, 10);
  } catch {
    return undefined;
  }
}

function projectMarkdown(project) {
  const title = project.title.replaceAll('[', '&#91;').replaceAll(']', '&#93;');
  return `- [${title}](${siteUrl}/projects/${project.slug})`;
}

async function main() {
  const firebaseConfig = JSON.parse(await readFile(
    resolve(repositoryRoot, 'src', 'environments', 'firebase-public-config.json'),
    'utf8'
  ));
  const app = initializeApp(firebaseConfig, 'public-seo-build');
  let publishedProjects;
  try {
    const snapshot = await getDocs(query(
      collection(getFirestore(app), 'projects'),
      where('published', '==', true)
    ));
    publishedProjects = snapshot.docs.map(document => ({ ...document.data(), id: document.id }));
  } finally {
    await deleteApp(app);
  }

  const seenSlugs = new Set();
  const projects = publishedProjects.map(project => {
    if (project.published !== true) throw new Error(`Unexpected non-published Firestore result: ${project.id}`);
    if (typeof project.title !== 'string' || !project.title.trim()) {
      throw new Error(`Published project ${project.id} has no usable title.`);
    }
    if (typeof project.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(project.slug)) {
      throw new Error(`Published project ${project.id} has a missing or invalid canonical slug.`);
    }
    if (seenSlugs.has(project.slug)) throw new Error(`Duplicate published project slug: ${project.slug}`);
    seenSlugs.add(project.slug);
    return project;
  }).sort((a, b) => a.slug.localeCompare(b.slug));

  const urls = new Set();
  const sitemapEntries = [];
  for (const page of staticPages) {
    const location = `${siteUrl}${page.path}`;
    if (urls.has(location)) continue;
    urls.add(location);
    sitemapEntries.push(`  <url>\n    <loc>${escapeXml(location)}</loc>\n    <priority>${page.priority}</priority>\n  </url>`);
  }
  for (const project of projects) {
    const location = `${siteUrl}/projects/${project.slug}`;
    if (urls.has(location)) throw new Error(`Duplicate sitemap URL: ${location}`);
    urls.add(location);
    const lastmod = formatLastModified(project.updatedAt);
    sitemapEntries.push([
      '  <url>',
      `    <loc>${escapeXml(location)}</loc>`,
      ...(lastmod ? [`    <lastmod>${lastmod}</lastmod>`] : []),
      '    <priority>0.7</priority>',
      '  </url>'
    ].join('\n'));
  }

  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...sitemapEntries,
    '</urlset>',
    ''
  ].join('\n');

  const llms = [
    '# Fortune Portfolio',
    '',
    '> The public portfolio of Fortune Mlilo, a software developer based in Cape Town, South Africa.',
    '',
    '## About',
    '',
    'Fortune Mlilo builds web applications, business systems and integrations. Publicly described work includes Angular and TypeScript front ends, PHP and Python services, WordPress and WooCommerce plugins, APIs, webhooks, hosting and cloud deployments.',
    '',
    '## Main pages',
    '',
    `- [Home](${siteUrl}/): Software development portfolio and introduction.`,
    `- [About](${siteUrl}/about): Background, experience, skills and education.`,
    `- [Portfolio](${siteUrl}/portfolio): Publicly published projects.`,
    `- [Contact](${siteUrl}/contact): Public contact details.`,
    '',
    '## Published project pages',
    '',
    ...(projects.length ? projects.map(projectMarkdown) : ['No published project detail pages are currently available.']),
    '',
    '## Skills and professional capabilities',
    '',
    'Angular, TypeScript, JavaScript, PHP, Python, WordPress, WooCommerce, FastAPI, MySQL, REST APIs, webhooks, AWS, Firebase, Git and GitHub, Figma, integrations, automation, hosting and technical SEO.',
    '',
    '## Contact and professional links',
    '',
    '- Email: [fmlilo15@outlook.com](mailto:fmlilo15@outlook.com)',
    '- [GitHub](https://github.com/FortuneFire)',
    '- [LinkedIn](https://www.linkedin.com/in/fortune-mlilo)',
    '- [Blog](https://pronounced.hashnode.dev/)',
    ''
  ].join('\n');

  await mkdir(outputDirectory, { recursive: true });
  await Promise.all([
    writeFile(resolve(outputDirectory, 'sitemap.xml'), sitemap, 'utf8'),
    writeFile(resolve(outputDirectory, 'llms.txt'), llms, 'utf8')
  ]);
  console.log(`Generated sitemap.xml and llms.txt with ${projects.length} published project URLs.`);
}

main().catch(error => {
  console.error('Failed to generate public SEO files:', error);
  process.exitCode = 1;
});
