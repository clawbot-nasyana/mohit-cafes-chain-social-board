const client = window.__CLIENT__ || {};
const source = window.__CONCEPTS__ || {};
const concepts = Array.isArray(source.concepts) ? source.concepts : [];
const grid = document.getElementById('postGrid');
const ratioButtons = Array.from(document.querySelectorAll('.ratio-btn'));
const downloadAllBtn = document.getElementById('downloadAllBtn');
let activeRatio = '1:1';

const [primary = '#FFD700', secondary = '#4CAF50', accent = '#AED581'] = Array.isArray(client.colors) ? client.colors : [];
document.documentElement.style.setProperty('--primary', primary);
document.documentElement.style.setProperty('--secondary', secondary);
document.documentElement.style.setProperty('--accent', accent);
document.documentElement.style.setProperty('--font-heading', `'${client.fonts?.heading || 'Raleway'}', sans-serif`);
document.documentElement.style.setProperty('--font-body', `'${client.fonts?.body || 'Raleway'}', sans-serif`);
document.getElementById('year').textContent = new Date().getFullYear();

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function capitalize(value) {
  return String(value || '')
    .split('-')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function ratioLabel(concept) {
  return `Concept ratio ${concept.ratio || '1:1'}`;
}

function renderCard(concept, index) {
  const tags = Array.isArray(concept.tags) ? concept.tags.slice(0, 3) : [];
  return `
    <article class="card">
      <div class="tile" data-id="${escapeHtml(concept.id || `concept-${index + 1}`)}">
        <div class="tile-inner">
          <div class="top-row">
            <div class="tag-list">${tags.map(tag => `<span class="tag">${escapeHtml(capitalize(tag))}</span>`).join('')}</div>
            <span class="concept-index">${String(index + 1).padStart(2, '0')}</span>
          </div>

          <div class="center-content">
            <span class="eyebrow">${escapeHtml(ratioLabel(concept))}</span>
            <h2 class="concept-title">${escapeHtml(concept.title || 'Untitled')}</h2>
            <span class="mood-chip">${escapeHtml(concept.mood || 'Cafe mood')}</span>
            <p class="description">${escapeHtml(concept.description || '')}</p>
          </div>

          <div class="bottom-row">
            <div class="bottom-brand">
              <img class="tile-logo" src="assets/logo.svg" alt="Brand logo">
            </div>
            <span class="ratio-note">${escapeHtml(activeRatio)} export</span>
          </div>
        </div>
      </div>
      <button class="download-btn" data-download="${escapeHtml(concept.id || `concept-${index + 1}`)}">Download PNG</button>
    </article>
  `;
}

function setRatio(ratio) {
  activeRatio = ratio;
  document.documentElement.style.setProperty('--tile-ratio', ratio === '4:5' ? '4 / 5' : '1 / 1');
  document.querySelectorAll('.ratio-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.ratio === ratio));
  document.querySelectorAll('.ratio-note').forEach(note => {
    note.textContent = `${ratio} export`;
  });
}

function renderGrid() {
  grid.innerHTML = concepts.map(renderCard).join('');
  setRatio(activeRatio);
  bindDownloads();
}

async function waitForAssets() {
  if (document.fonts?.ready) await document.fonts.ready;
  const imgs = Array.from(document.images).filter(img => !img.complete);
  if (!imgs.length) return;
  await Promise.all(imgs.map(img => new Promise(resolve => {
    img.addEventListener('load', resolve, { once: true });
    img.addEventListener('error', resolve, { once: true });
  })));
}

async function exportTile(tile, index) {
  await waitForAssets();
  const targetSize = activeRatio === '4:5'
    ? { width: 1080, height: 1350 }
    : { width: 1080, height: 1080 };

  const canvas = await html2canvas(tile, {
    backgroundColor: '#18120c',
    scale: 2,
    useCORS: true,
    width: tile.offsetWidth,
    height: tile.offsetHeight,
    onclone: clonedDoc => {
      const clonedTile = clonedDoc.querySelector(`.tile[data-id="${CSS.escape(tile.dataset.id)}"]`);
      if (!clonedTile) return;
      clonedTile.style.width = `${targetSize.width}px`;
      clonedTile.style.height = `${targetSize.height}px`;
      clonedTile.style.aspectRatio = activeRatio === '4:5' ? '4 / 5' : '1 / 1';
    }
  });

  return new Promise(resolve => {
    canvas.toBlob(blob => resolve({
      blob,
      filename: `${client.clientSlug || 'board'}_${String(index + 1).padStart(2, '0')}_${slugify(tile.dataset.id)}_${activeRatio.replace(':', 'x')}.png`
    }), 'image/png');
  });
}

function triggerDownload(blob, filename) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1200);
}

function bindDownloads() {
  document.querySelectorAll('.download-btn').forEach(button => {
    button.addEventListener('click', async () => {
      const original = button.textContent;
      button.disabled = true;
      button.textContent = 'Rendering…';
      try {
        const tile = document.querySelector(`.tile[data-id="${CSS.escape(button.dataset.download)}"]`);
        const tiles = Array.from(document.querySelectorAll('.tile'));
        const index = tiles.indexOf(tile);
        const { blob, filename } = await exportTile(tile, index);
        triggerDownload(blob, filename);
      } catch (error) {
        console.error(error);
        alert('Export failed for this tile.');
      } finally {
        button.disabled = false;
        button.textContent = original;
      }
    });
  });
}

ratioButtons.forEach(button => {
  button.addEventListener('click', () => setRatio(button.dataset.ratio));
});

downloadAllBtn.addEventListener('click', async () => {
  const buttons = Array.from(document.querySelectorAll('.download-btn'));
  const tiles = Array.from(document.querySelectorAll('.tile'));
  if (!tiles.length) return;

  const original = downloadAllBtn.textContent;
  downloadAllBtn.disabled = true;
  downloadAllBtn.textContent = 'Rendering…';

  try {
    const zip = new JSZip();
    for (let i = 0; i < tiles.length; i += 1) {
      const { blob, filename } = await exportTile(tiles[i], i);
      zip.file(filename, blob);
      if (buttons[i]) buttons[i].textContent = 'Queued';
    }

    const archive = await zip.generateAsync({ type: 'blob' });
    triggerDownload(archive, `${client.clientSlug || 'social-board'}_${activeRatio.replace(':', 'x')}.zip`);
  } catch (error) {
    console.error(error);
    alert('Failed to export all posts.');
  } finally {
    buttons.forEach(button => {
      button.textContent = 'Download PNG';
      button.disabled = false;
    });
    downloadAllBtn.disabled = false;
    downloadAllBtn.textContent = original;
  }
});

renderGrid();
