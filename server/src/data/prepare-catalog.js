// Refreshes the local development dataset from DummyJSON; seeding itself is offline.
const fs = require('node:fs/promises');
const path = require('node:path');

const groups = {
  style: { name: 'Style', sources: ['mens-shirts', 'tops', 'womens-dresses', 'womens-bags', 'womens-jewellery', 'sunglasses', 'mens-watches', 'womens-watches'] },
  footwear: { name: 'Footwear', sources: ['mens-shoes', 'womens-shoes'] },
  beauty: { name: 'Beauty', sources: ['beauty', 'fragrances', 'skin-care'] },
  home: { name: 'Home & Living', sources: ['home-decoration', 'furniture', 'kitchen-accessories'] },
  tech: { name: 'Tech', sources: ['laptops', 'mobile-accessories', 'smartphones', 'tablets'] },
  active: { name: 'Sport & Fitness', sources: ['sports-accessories'] },
};

const target = path.join(__dirname, '../../assets/catalog');
const slugify = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function download(url, file) {
  const filename = path.join(target, file);
  try { await fs.access(filename); return `/catalog-media/${file}`; } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`Image returned ${response.status}`);
  const content = Buffer.from(await response.arrayBuffer());
  if (content.subarray(8, 12).toString() !== 'WEBP') throw new Error('Expected a WebP image.');
  await fs.writeFile(filename, content);
  return `/catalog-media/${file}`;
}

async function run() {
  const response = await fetch('https://dummyjson.com/products?limit=0', { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error('The sample catalog is unavailable.');
  const { products } = await response.json();
  const categories = [];
  const queue = [];
  for (const [slug, { name, sources }] of Object.entries(groups)) {
    categories.push({ name, slug, description: `Explore ShopZen’s ${name.toLowerCase()} selection.` });
    queue.push(...products.filter((product) => sources.includes(product.category)).slice(0, 25).map((product) => ({ ...product, group: slug })));
  }
  await fs.mkdir(target, { recursive: true });
  await Promise.all(Array.from({ length: 14 }, async () => {
    for (const product of queue) {
      if (product.claimed) continue;
      product.claimed = true;
      const slug = `${slugify(product.title)}-${product.id}`;
      const sources = product.images.filter(Boolean).slice(0, 3);
      if (sources.length < 2) sources.push(product.thumbnail);
      const images = await Promise.all(sources.map(async (url, index) => {
        try { return await download(url, `${slug}-${index + 1}.webp`); } catch (error) {
          console.warn(`${slug}: ${error.message}`);
          return null;
        }
      }));
      product.local = { slug, name: product.title, description: product.description, category: product.group,
        price: Math.max(9900, Math.round(product.price * 80) * 100), stock: product.stock,
        images: images.filter(Boolean), tags: [...new Set([product.category, ...product.tags, product.brand].filter(Boolean).map((tag) => tag.toLowerCase()))],
        reviews: (product.reviews || []).map(({ reviewerName, rating, comment }) => ({ name: reviewerName, rating, comment })),
      };
    }
  }));
  const entries = queue.map((item) => item.local).filter((entry) => entry.images.length);
  if (entries.length < 100) throw new Error(`Only ${entries.length} products have images.`);
  for (const category of categories) category.image = entries.find((entry) => entry.category === category.slug)?.images[0];
  await fs.writeFile(path.join(__dirname, 'catalog.json'), JSON.stringify({ categories, products: entries }, null, 2) + '\n');
  console.log(`Prepared ${entries.length} products with local images.`);
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
