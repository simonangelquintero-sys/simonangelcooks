const NEWS_KEY = "latest-news";
const REFRESH_SECRET = "simon-news-2026-utah";


const RSS_FEEDS = [
  // Fuentes en inglés
  {
    name: "Restaurant Business",
    url: "https://restaurantbusinessonline.com/rss.xml",
    category: "Restaurantes"
  },
  {
    name: "QSR Magazine",
    url: "https://www.qsrmagazine.com/rss.xml",
    category: "Restaurantes"
  },
  {
    name: "Food Business News",
    url: "https://www.foodbusinessnews.net/rss",
    category: "Ingredientes"
  },
  {
    name: "Baking Business",
    url: "https://www.bakingbusiness.com/rss",
    category: "Panadería"
  },
  // Fuentes en español
  {
    name: "Bienmesabe - El Estímulo",
    url: "https://elestimulo.com/bienmesabe/feed/",
    category: "Gastronomía venezolana"
  },
  {
    name: "Gastronomía & Cía",
    url: "https://www.gastronomiaycia.republica.com/feed/",
    category: "Gastronomía"
  },
  {
    name: "Directo al Paladar",
    url: "https://www.directoalpaladar.com/index.xml",
    category: "Cocina"
  },
  {
    name: "Planeta Bake",
    url: "https://www.planetabake.es/feed/",
    category: "Panadería"
  }
];


const DEFAULT_NEWS = {
  featured: {
    kicker: "Actualidad gastronómica",
    title: "Panorama editorial gastronómico",
    summary:
      "La sección editorial se actualiza automáticamente con una selección de noticias del sector gastronómico y alimentario.",
    whyItMatters:
      "Ayuda a mantener la sección activa mientras se consolidan fuentes y criterios editoriales.",
    publishedAt: new Date().toISOString(),
    sourceName: "Simon Angel Cooks",
    sourceUrl: "https://simonangelcooks.com/noticias"
  },
  latest: []
};


const KEYWORDS = [
  // Inglés
  "food",
  "restaurant",
  "restaurants",
  "bakery",
  "baking",
  "bread",
  "pastry",
  "menu",
  "menus",
  "chef",
  "kitchen",
  "dining",
  "hospitality",
  "ingredient",
  "ingredients",
  "beverage",
  "beverages",
  "snack",
  "snacks",
  "grocery",
  "consumer",
  "culinary",
  // Español existente
  "panadería",
  "panaderia",
  "pastelería",
  "pasteleria",
  "restaurante",
  "restaurantes",
  "gastronomía",
  "gastronomia",
  "alimentos",
  "comida",
  "insumos",
  // Español nuevo
  "receta",
  "recetas",
  "cocina",
  "sabor",
  "sabores",
  "ingrediente",
  "panadero",
  "pastelero",
  "hostelería",
  "hosteleria",
  "tendencia",
  "tendencias",
  "mercado",
  "nutrición",
  "nutricion",
  "alimentación",
  "alimentacion",
  "venezolana",
  "venezolano",
  "criollo",
  "criolla",
  "arepa",
  "arepas",
  "cacao",
  "repostería",
  "reposteria",
  "bebida",
  "bebidas",
  "producto",
  "productos"
];


function jsonResponse(data, init = {}) {
  return Response.json(data, {
    headers: {
      "content-type": "application/json; charset=UTF-8",
      "cache-control": "public, max-age=300"
    },
    ...init
  });
}


async function getStoredNews(env) {
  const stored = await env.NEWS_KV.get(NEWS_KEY, "json");
  return stored || DEFAULT_NEWS;
}


async function saveNews(env, payload) {
  await env.NEWS_KV.put(NEWS_KEY, JSON.stringify(payload));
}


function decodeHtmlEntities(text = "") {
  if (typeof text !== "string") return text ?? "";

  return text
    .replace(/&#8217;/g, "'")
    .replace(/&#8216;/g, "'")
    .replace(/&#8220;/g, "\"")
    .replace(/&#8221;/g, "\"")
    .replace(/&#8211;/g, "-")
    .replace(/&#8212;/g, "-")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#160;/g, " ")
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, "$1");
}


function stripHtml(text = "") {
  return decodeHtmlEntities(text)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}


function extractTag(block, tagName) {
  const regex = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const match = block.match(regex);
  return match ? stripHtml(match[1]) : "";
}


function extractLink(block) {
  // Atom: //..." rel="alternate" />
  const atomMatch = block.match(/[^>]+href="([^"]+)"[^>]*\/?>/i);
  if (atomMatch && atomMatch[1].startsWith("http")) {
    return atomMatch[1].trim();
  }

  // RSS: >http://...</link>
  const rssMatch = block.match(/>(https?:\/\/[^<]+)<\/link>/i);
  if (rssMatch) {
    return rssMatch[1].trim();
  }

  // Fallback: primera URL absoluta en el bloque
  const fallback = block.match(/(https?:\/\/[^\s"'<>]+)/i);
  if (fallback) {
    return fallback[1].trim();
  }

  return "";
}


function parseItemsFromXml(xml) {
  const itemMatches = [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)].map((m) => m[0]);
  if (itemMatches.length > 0) {
    return itemMatches.map(parseSingleItem).filter(Boolean);
  }

  const entryMatches = [...xml.matchAll(/<entry\b[\s\S]*?<\/entry>/gi)].map((m) => m[0]);
  return entryMatches.map(parseSingleEntry).filter(Boolean);
}


function parseSingleItem(itemXml) {
  const titleRaw = extractTag(itemXml, "title");
  const link = extractLink(itemXml);
  const descriptionRaw =
    extractTag(itemXml, "description") ||
    extractTag(itemXml, "content:encoded") ||
    extractTag(itemXml, "content");
  const pubDate =
    extractTag(itemXml, "pubDate") ||
    extractTag(itemXml, "dc:date") ||
    extractTag(itemXml, "published") ||
    extractTag(itemXml, "updated");

  if (!titleRaw || !link) return null;

  return {
    title: decodeHtmlEntities(titleRaw),
    link,
    description: decodeHtmlEntities(descriptionRaw),
    pubDate
  };
}


function parseSingleEntry(entryXml) {
  const titleRaw = extractTag(entryXml, "title");
  const link = extractLink(entryXml);
  const descriptionRaw =
    extractTag(entryXml, "summary") ||
    extractTag(entryXml, "content");
  const pubDate =
    extractTag(entryXml, "updated") ||
    extractTag(entryXml, "published");

  if (!titleRaw || !link) return null;

  return {
    title: decodeHtmlEntities(titleRaw),
    link,
    description: decodeHtmlEntities(descriptionRaw),
    pubDate
  };
}


function normalizeDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return new Date().toISOString();
  return date.toISOString();
}


function includesKeyword(text = "") {
  const normalized = text.toLowerCase();
  return KEYWORDS.some((keyword) => normalized.includes(keyword));
}


function createSummary(text = "") {
  const clean = stripHtml(text);
  if (!clean) {
    return "Resumen breve generado automáticamente a partir de la fuente original.";
  }
  return clean.length > 220 ? `${clean.slice(0, 217)}...` : clean;
}


function guessKicker(sourceCategory, title, description) {
  const combined = `${title} ${description}`.toLowerCase();

  if (
    combined.includes("bakery") || combined.includes("baking") ||
    combined.includes("bread") || combined.includes("pan") ||
    combined.includes("panadería") || combined.includes("repostería") ||
    combined.includes("pastelería") || combined.includes("arepa")
  ) {
    return "Panadería";
  }

  if (
    combined.includes("ingredient") || combined.includes("ingredients") ||
    combined.includes("supply") || combined.includes("commodity") ||
    combined.includes("ingrediente") || combined.includes("insumo") ||
    combined.includes("cacao") || combined.includes("producto")
  ) {
    return "Ingredientes";
  }

  if (
    combined.includes("restaurant") || combined.includes("menu") ||
    combined.includes("dining") || combined.includes("qsr") ||
    combined.includes("restaurante") || combined.includes("menú") ||
    combined.includes("cocina") || combined.includes("chef")
  ) {
    return "Restaurantes";
  }

  if (
    combined.includes("venezolana") || combined.includes("venezolano") ||
    combined.includes("criollo") || combined.includes("criolla") ||
    combined.includes("venezuela")
  ) {
    return "Gastronomía venezolana";
  }

  return sourceCategory || "Actualidad gastronómica";
}


function buildWhyItMatters(item) {
  const text = `${item.title} ${item.description}`.toLowerCase();

  if (
    text.includes("price") || text.includes("cost") ||
    text.includes("commodity") || text.includes("supply") ||
    text.includes("precio") || text.includes("costo") ||
    text.includes("mercado") || text.includes("insumo")
  ) {
    return "Puede impactar costos, abastecimiento y toma de decisiones en negocios gastronómicos.";
  }

  if (
    text.includes("consumer") || text.includes("trend") ||
    text.includes("demand") || text.includes("tendencia") ||
    text.includes("consumidor") || text.includes("demanda")
  ) {
    return "Ayuda a entender cambios en preferencias del consumidor y oportunidades de adaptación.";
  }

  if (
    text.includes("restaurant") || text.includes("menu") ||
    text.includes("operator") || text.includes("restaurante") ||
    text.includes("menú") || text.includes("cocina")
  ) {
    return "Aporta contexto útil para operadores, propuestas de menú y experiencia del cliente.";
  }

  if (
    text.includes("venezolana") || text.includes("venezolano") ||
    text.includes("criollo") || text.includes("criolla") ||
    text.includes("arepa") || text.includes("cacao")
  ) {
    return "Relevante para conocer y difundir la gastronomía venezolana y su impacto cultural.";
  }

  return "Aporta contexto útil para seguir tendencias relevantes en gastronomía, alimentos y hospitalidad.";
}


async function fetchFeed(feed) {
  try {
    const response = await fetch(feed.url, {
      headers: {
        "user-agent": "SimonAngelCooksNewsBot/1.0"
      }
    });

    if (!response.ok) {
      throw new Error(`Feed error ${response.status}`);
    }

    const xml = await response.text();
    const items = parseItemsFromXml(xml);

    return items.map((item) => ({
      sourceName: feed.name,
      sourceUrl: item.link,
      title: decodeHtmlEntities(item.title),
      description: decodeHtmlEntities(item.description),
      publishedAt: normalizeDate(item.pubDate),
      category: guessKicker(feed.category, item.title, item.description)
    }));
  } catch (error) {
    return [];
  }
}


async function buildNewsPayload() {
  const feedResults = await Promise.all(RSS_FEEDS.map(fetchFeed));
  const merged = feedResults.flat();

  const filtered = merged
    .filter((item) => includesKeyword(`${item.title} ${item.description}`))
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

  if (filtered.length === 0) {
    return DEFAULT_NEWS;
  }

  const featuredItem = filtered[0];
  const latestItems = filtered.slice(1, 4);

  return {
    featured: {
      kicker: featuredItem.category || "Actualidad gastronómica",
      title: decodeHtmlEntities(featuredItem.title),
      summary: decodeHtmlEntities(createSummary(featuredItem.description)),
      whyItMatters: decodeHtmlEntities(buildWhyItMatters(featuredItem)),
      publishedAt: featuredItem.publishedAt,
      sourceName: decodeHtmlEntities(featuredItem.sourceName),
      sourceUrl: featuredItem.sourceUrl
    },
    latest: latestItems.map((item) => ({
      kicker: item.category || "Actualidad gastronómica",
      title: decodeHtmlEntities(item.title),
      summary: decodeHtmlEntities(createSummary(item.description)),
      publishedAt: item.publishedAt,
      sourceName: decodeHtmlEntities(item.sourceName),
      sourceUrl: item.sourceUrl
    }))
  };
}

js
async function refreshNews(env) {
  const payload = await buildNewsPayload();
  await saveNews(env, payload);
  return payload;
}