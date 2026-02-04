import sys
import re

# Read original file
with open('static/visualizer.js', 'r') as f:
    content = f.read()

# Define start of function
func_start = 'function showAggregatedInteractionsModal(nodeLinks, clickedNode) {'
start_idx = content.find(func_start)

if start_idx == -1:
    print("Function not found!")
    sys.exit(1)

# Find end of function
open_braces = 0
end_idx = -1
for i in range(start_idx, len(content)):
    if content[i] == '{':
        open_braces += 1
    elif content[i] == '}':
        open_braces -= 1
        if open_braces == 0:
            end_idx = i + 1
            break

if end_idx == -1:
    print("Function end not found!")
    sys.exit(1)

# NEW FUNCTION IMPLEMENTATION
new_func = r"""function showAggregatedInteractionsModal(nodeLinks, clickedNode) {
  const nodeId = clickedNode.id;
  const nodeLabel = clickedNode.label || nodeId;
  const lookupId = clickedNode.originalId || nodeLabel;

  // Resolve Actual Links (Pathway Context Logic)
  let actualLinks = nodeLinks;
  if (clickedNode.pathwayId && SNAP && SNAP.interactions) {
    const interactionData = SNAP.interactions.filter(interaction => {
      const src = interaction.source || '';
      const tgt = interaction.target || '';
      return src === lookupId || tgt === lookupId;
    });
    if (interactionData.length > 0) {
      actualLinks = interactionData.map(interaction => ({
        data: interaction,
        source: { id: interaction.source, originalId: interaction.source },
        target: { id: interaction.target, originalId: interaction.target },
        arrow: interaction.arrow,
        direction: interaction.direction
      }));
    }
  }

  // Pathway Context & Filtering
  const currentPathwayId = clickedNode.pathwayId || clickedNode._pathwayContext?.id;
  const isPathwayExpanded = !!currentPathwayId;
  let pathwayFilterIndicatorHTML = '';
  let otherPathwaysHTML = '';

  if (isPathwayExpanded && currentPathwayId) {
    const pathwayNode = nodeMap.get(currentPathwayId);
    const pathwayLabel = clickedNode._pathwayContext?.name || pathwayNode?.label || currentPathwayId.replace('pathway_', '');

    // Filter logic
    const pathwaysToCheck = new Set([currentPathwayId]);
    const childrenMap = window.getPathwayChildrenMap?.() || new Map();
    const addDescendants = (id) => {
        const children = childrenMap.get(id);
        if (children) children.forEach(c => { if(!pathwaysToCheck.has(c)) { pathwaysToCheck.add(c); addDescendants(c); }});
    };
    addDescendants(currentPathwayId);

    const pathwayData = window.getRawPathwayData?.() || [];
    const allowedInteractors = new Set();
    pathwaysToCheck.forEach(pwId => {
        const pw = pathwayData.find(p => (p.id || `pathway_${p.name.replace(/\s+/g, '_')}`) === pwId);
        if (pw && pw.interactor_ids) pw.interactor_ids.forEach(id => allowedInteractors.add(id));
    });
    allowedInteractors.add(SNAP.main);

    const unfilteredCount = actualLinks.length;
    actualLinks = actualLinks.filter(link => {
       const otherId = (link.source.originalId || link.source) === lookupId
            ? (link.target.originalId || link.target)
            : (link.source.originalId || link.source);
       return allowedInteractors.has(otherId);
    });

    // Indicator HTML
    if (unfilteredCount > actualLinks.length) {
        pathwayFilterIndicatorHTML = `
            <div class="pathway-filter-indicator">
                <span class="filter-icon">🔍</span>
                <span>Showing interactions in <strong>${escapeHtml(pathwayLabel)}</strong></span>
                <span class="filter-count">(${actualLinks.length}/${unfilteredCount})</span>
            </div>`;
    }
  }

  // --- Group Interactions ---
  // Direct vs Indirect logic
  const directLinks = [];
  const indirectLinks = [];
  const sharedLinks = [];

  // Helper to get raw data
  const getRaw = (l) => l.data || l;

  actualLinks.forEach(link => {
    const raw = getRaw(link);
    const type = raw.interaction_type || 'direct';
    if (type === 'indirect') indirectLinks.push(link);
    else if (type === 'shared') sharedLinks.push(link);
    else directLinks.push(link);
  });

  // --- RENDER CARD FUNCTION ---
  function renderCard(link, type) {
    const L = getRaw(link);

    // Name Resolution
    let srcName = L.semanticSource || ((link.source && link.source.id) ? link.source.id : link.source);
    let tgtName = L.semanticTarget || ((link.target && link.target.id) ? link.target.id : link.target);
    if (srcName && srcName.originalId) srcName = srcName.originalId;
    if (tgtName && tgtName.originalId) tgtName = tgtName.originalId;
    if (typeof srcName === 'string') srcName = srcName.split('@')[0];
    if (typeof tgtName === 'string') tgtName = tgtName.split('@')[0];

    // Arrow Symbol & Class
    const arrow = L.arrow || 'binds';
    const arrowClass = arrow === 'activates' ? 'activates' :
                       arrow === 'inhibits' ? 'inhibits' :
                       arrow === 'regulates' ? 'regulates' : 'binds';

    const arrowMap = { 'activates': '→', 'inhibits': '⊣', 'binds': '–', 'regulates': '↝' };
    const symbol = arrowMap[arrow] || '→';

    // Partner Name (The one that isn't the lookupId)
    const isSrc = srcName === lookupId;
    const partner = isSrc ? tgtName : srcName;
    const relationText = isSrc ? `${symbol} ${partner}` : `${partner} ${symbol}`;
    const title = `${srcName} ${symbol} ${tgtName}`;

    // Functions
    const functions = L.functions || [];
    let funcHTML = '';
    if (functions.length > 0) {
        funcHTML = '<div style="display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px;">';
        functions.forEach(f => {
             const fName = typeof f === 'string' ? f : f.function;
             funcHTML += `<span style="font-size: 11px; background: rgba(255,255,255,0.1); padding: 2px 6px; border-radius: 4px;">${escapeHtml(fName)}</span>`;
        });
        funcHTML += '</div>';
    }

    return `
    <div class="interaction-card">
        <div class="int-card-header">
            <span class="int-partner" title="${escapeHtml(title)}">${escapeHtml(partner)}</span>
            <span class="int-badge ${arrowClass}">${arrow}</span>
        </div>
        ${L.support_summary ? `<div class="int-details">${escapeHtml(L.support_summary)}</div>` : ''}
        ${funcHTML}
        ${L.pmids && L.pmids.length ? `<div style="margin-top:8px; font-size:10px; color:#64748b;">${L.pmids.length} Citations</div>` : ''}
    </div>
    `;
  }

  // --- Build Content ---
  let sectionsHTML = '';

  const buildSection = (title, links, colorClass) => {
    if (!links.length) return '';
    return `
      <div class="modal-section">
         <h4 class="modal-section-title" style="color: ${colorClass}">${title} (${links.length})</h4>
         <div class="interaction-grid">
            ${links.map(l => renderCard(l)).join('')}
         </div>
      </div>
    `;
  };

  sectionsHTML += buildSection('DIRECT INTERACTIONS', directLinks, '#3b82f6');
  sectionsHTML += buildSection('INDIRECT INTERACTIONS', indirectLinks, '#f59e0b');
  sectionsHTML += buildSection('SHARED INTERACTIONS', sharedLinks, '#9333ea');

  if (!sectionsHTML) {
    sectionsHTML = '<div style="padding: 40px; text-align: center; color: #64748b;">No interactions found in this context.</div>';
  }

  // --- Footer Buttons ---
  const footerHTML = `
      <div class="modal-footer" style="padding: 24px 32px; background: rgba(0,0,0,0.2); display: flex; justify-content: flex-end; gap: 12px;">
         <button onclick="handleQueryFromModal('${escapeHtml(lookupId)}')" class="btn-primary" style="padding: 8px 16px; background: #3b82f6; color: white; border: none; border-radius: 6px; cursor: pointer;">Query Network</button>
      </div>
  `;

  // --- Open Modal ---
  // Using the new HTML structure we injected into visualizer.py
  const modalTitleEl = document.getElementById('modalTitle');
  const modalSubtitleEl = document.getElementById('modalSubtitle');
  const modalBodyEl = document.getElementById('modalBody');
  const modalEl = document.getElementById('modal');

  if (modalTitleEl) modalTitleEl.textContent = lookupId;
  if (modalSubtitleEl) modalSubtitleEl.textContent = `${actualLinks.length} Interactions`;
  if (modalBodyEl) modalBodyEl.innerHTML = pathwayFilterIndicatorHTML + sectionsHTML + footerHTML;

  if (modalEl) modalEl.classList.add('active');
  modalOpen = true;
  document.addEventListener('keydown', handleModalEscape);
}"""

# Perform replacement
new_content = content[:start_idx] + new_func + content[end_idx:]

with open('static/visualizer.js', 'w') as f:
    f.write(new_content)

print("Successfully updated showAggregatedInteractionsModal")
