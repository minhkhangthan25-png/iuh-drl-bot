/**
 * Parser cho trang https://doantn.iuh.edu.vn/doanvien.html
 */

const HTML_ENTITIES = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": "\"",
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " "
};

export function decodeHtmlEntities(str) {
  if (!str) return "";
  return str
    .replace(/&(?:amp|lt|gt|quot|#39|apos|nbsp);/gi, (m) => HTML_ENTITIES[m.toLowerCase()] || m)
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)));
}

export function stripTags(html) {
  if (!html) return "";
  return decodeHtmlEntities(html.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

export function splitTitleAndSlot(rawTitle) {
  const cleaned = (rawTitle || "").replace(/\s+/g, " ").trim();
  const match = cleaned.match(/^(.*?)\s*\((\d+\s*\/\s*\d+)\)\s*$/);
  if (match) {
    return {
      title: match[1].trim(),
      slot: match[2].replace(/\s+/g, "")
    };
  }
  return { title: cleaned, slot: "" };
}

function fallbackHash(text) {
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) {
    hash = ((hash << 5) + hash) + text.charCodeAt(i);
    hash |= 0;
  }
  return `hash_${Math.abs(hash)}`;
}

export function parsePoints(pointsText) {
  const normalized = (pointsText || "").replace(",", ".").trim();
  const match = normalized.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) ? num : null;
}

export function isLoggedInHtml(html, finalUrl = "") {
  if (!html) return false;
  if (/login\.html/i.test(finalUrl)) return false;
  if (/id=["']frmLogin["']/i.test(html) || /name=["']btLogin["']/i.test(html)) {
    return false;
  }
  return /logout\.html/i.test(html) || /tblDoanvien/i.test(html);
}

export function parseDoanVienPage(html, finalUrl = "") {
  if (!isLoggedInHtml(html, finalUrl)) {
    return { loggedIn: false, activities: [] };
  }

  let searchScope = html;
  const tab1Start = html.search(/<div[^>]*\bid=["']tab1["'][^>]*>/i);
  if (tab1Start !== -1) {
    const tab2Start = html.slice(tab1Start + 1).search(/<div[^>]*\bid=["']tab2["'][^>]*>/i);
    searchScope = tab2Start !== -1
      ? html.slice(tab1Start, tab1Start + 1 + tab2Start)
      : html.slice(tab1Start);
  }

  const tableMatch = searchScope.match(
    /<table[^>]*\bclass=["'][^"']*\btblDoanvien\b[^"']*["'][^>]*>([\s\S]*?)<\/table>/i
  );
  if (!tableMatch) {
    return { loggedIn: true, activities: [] };
  }

  const tableInner = tableMatch[1];
  const tbodyMatch = tableInner.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
  const rowsContainer = tbodyMatch ? tbodyMatch[1] : tableInner;

  const activities = [];
  const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let trMatch;

  while ((trMatch = trRegex.exec(rowsContainer)) !== null) {
    const rowHtml = trMatch[1];
    if (/<th\b/i.test(rowHtml) && !/<td\b/i.test(rowHtml)) {
      continue;
    }

    const cells = [];
    const tdRegex = /<td\b[^>]*>([\s\S]*?)<\/td>/gi;
    let tdMatch;
    while ((tdMatch = tdRegex.exec(rowHtml)) !== null) {
      cells.push(tdMatch[1]);
    }

    if (cells.length < 5) continue;

    const titleCellHtml = cells[1];
    const modalMatch = titleCellHtml.match(/data-target=["']#myModal_(\d+)["']/i);
    const rawTitle = stripTags(titleCellHtml);
    if (!rawTitle) continue;

    const { title, slot } = splitTitleAndSlot(rawTitle);
    const semester = stripTags(cells[2]);
    const pointsText = stripTags(cells[3]);
    const points = parsePoints(pointsText);
    const deadline = stripTags(cells[4]);
    const statusText = cells[5] ? stripTags(cells[5]) : "";

    const isFull = /đã đủ số lượng/i.test(statusText);
    const id = modalMatch
      ? `modal_${modalMatch[1]}`
      : fallbackHash(`${title}|${semester}|${deadline}`);

    activities.push({
      id,
      title,
      slot,
      semester,
      pointsText,
      points,
      deadline,
      status: statusText || "Đang mở",
      isFull
    });
  }

  return { loggedIn: true, activities };
}
