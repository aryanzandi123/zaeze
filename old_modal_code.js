function showAggregatedInteractionsModal(nodeLinks, clickedNode) {
  const nodeId = clickedNode.id;
  const nodeLabel = clickedNode.label || nodeId;
  // For pathway-expanded nodes, use originalId to look up actual interaction data
  const lookupId = clickedNode.originalId || nodeLabel;

  // If this is a pathway-expanded node and nodeLinks is empty or only contains pathway links,
  // look up the actual interaction data from SNAP.interactions
  let actualLinks = nodeLinks;
  if (clickedNode.pathwayId && SNAP && SNAP.interactions) {
    // Find interactions involving this protein
    const interactionData = SNAP.interactions.filter(interaction => {
      const src = interaction.source || '';
      const tgt = interaction.target || '';
      return src === lookupId || tgt === lookupId;
    });

    // Convert SNAP.interactions to link-like objects for the modal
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

  // ═══════════════════════════════════════════════════════════════
  // PATHWAY FILTERING: Filter interactions by pathway context
  // ═══════════════════════════════════════════════════════════════
  // ✅ FIXED: Use _pathwayContext from card view if available
  const currentPathwayId = clickedNode.pathwayId || clickedNode._pathwayContext?.id;
  const isPathwayExpanded = !!currentPathwayId;
  let pathwayFilterIndicatorHTML = '';
  let otherPathwaysHTML = '';
  let chainContextHTML = '';
  let pathwayLabel = '';  // Declare at outer scope for use in renderInteractionSection

  if (isPathwayExpanded && currentPathwayId) {
    // Get pathway's interactor set
    const pathwayNode = nodeMap.get(currentPathwayId);
    const pathwayInteractors = new Set(pathwayNode?.interactorIds || pathwayToInteractors.get(currentPathwayId) || []);
    // ✅ FIXED: Prioritize _pathwayContext.name from card view
    pathwayLabel = clickedNode._pathwayContext?.name || pathwayNode?.label || currentPathwayId.replace('pathway_', '');  // Assign (not redeclare)

    // Filter to pathway-relevant interactions
    const unfilteredCount = actualLinks.length;
    actualLinks = actualLinks.filter(link => {
      const L = link.data || {};
      const src = L.source || link.source?.originalId || link.source;
      const tgt = L.target || link.target?.originalId || link.target;
      const otherProtein = (src === lookupId) ? tgt : src;

      // Keep if: main protein OR in same pathway OR is shared between pathway interactors
      if (otherProtein === SNAP.main) return true;
      if (pathwayInteractors.has(otherProtein)) return true;
      // For shared links, check if BOTH proteins are in pathway
      if (L._is_shared_link) {
        return pathwayInteractors.has(src) && pathwayInteractors.has(tgt);
      }
      return false;
    });

    console.log(`[Pathway Filter] ${lookupId}: ${actualLinks.length}/${unfilteredCount} interactions in "${pathwayLabel}"`);

    // Build pathway context indicator (always show current pathway)
    // Show filtering count only when some interactions were filtered out
    const filterCount = actualLinks.length < unfilteredCount
      ? `<span style="color: var(--color-text-secondary);">(${actualLinks.length} of ${unfilteredCount})</span>`
      : '';
    pathwayFilterIndicatorHTML = `
      <div class="pathway-filter-indicator">
        <span>Pathway:</span>
        <span class="pathway-name">${escapeHtml(pathwayLabel)}</span>
        ${filterCount}
      </div>
    `;

    // Find OTHER pathways this protein appears in (for cross-reference)
    const otherPathways = nodes
      .filter(n => n.type === 'pathway' && n.id !== currentPathwayId)
      .filter(n => {
        const pwInteractors = n.interactorIds || pathwayToInteractors.get(n.id) || new Set();
        return (Array.isArray(pwInteractors) ? pwInteractors.includes(lookupId) : pwInteractors.has(lookupId));
      })
      .map(n => ({ id: n.id, label: n.label }));

    if (otherPathways.length > 0) {
      otherPathwaysHTML = `
        <div class="other-pathways-section">
          <div class="other-pathways-label">Also appears in:</div>
          <div class="other-pathways-tags">
            ${otherPathways.map(p => `
              <button class="pathway-tag" onclick="switchToPathway('${p.id}', '${currentPathwayId}')">
                ${escapeHtml(p.label)}
              </button>
            `).join('')}
          </div>
        </div>
      `;
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // CHAIN CONTEXT BANNER: Show full chain for indirect interactors
  // ═══════════════════════════════════════════════════════════════
  const nodeData = clickedNode.interactionData || clickedNode;
  const isIndirectNode = nodeData.interaction_type === 'indirect' || clickedNode.interaction_type === 'indirect';
  const mediator = nodeData.upstream_interactor || clickedNode.upstream_interactor;

  if (isIndirectNode && mediator) {
    const chainWithArrows = nodeData.chain_with_arrows || [];
    let chainDisplay = '';

    if (chainWithArrows.length > 0) {
      // Build typed chain: ATXN3 → PNKP ⊣ ATM
      chainDisplay = chainWithArrows.map((seg, i) => {
        const arrowSymbols = {
          'activates': ' → ',
          'inhibits': ' ⊣ ',
          'binds': ' — ',
          'regulates': ' ↔ '
        };
        const arrow = arrowSymbols[seg.arrow] || ' → ';
        return i === chainWithArrows.length - 1
          ? `${escapeHtml(seg.from)}${arrow}${escapeHtml(seg.to)}`
          : `${escapeHtml(seg.from)}${arrow}`;
      }).join('');
    } else {
      // Fallback to simple chain
      chainDisplay = `${escapeHtml(SNAP.main)} → ${escapeHtml(mediator)} → ${escapeHtml(lookupId)}`;
    }

    chainContextHTML = `
      <div class="chain-context-banner">
        <span class="chain-label">Full Chain:</span>
        <code class="chain-path">${chainDisplay}</code>
      </div>
    `;
  }

  // Group links by type (direct, indirect, shared)
  // Uses interaction_type field to distinguish:
  // - Direct: direct protein-protein interaction
  // - Indirect: interaction chain (e.g., ATXN3 → PARK2 → BCL2)
  const directLinks = [];
  const indirectLinks = [];
  const sharedLinks = [];

  actualLinks.forEach(link => {
    const L = link.data || {};
    if (L._is_shared_link) {
      sharedLinks.push(link);
    } else if (L.interaction_type === 'indirect') {
      indirectLinks.push(link);
    } else {
      directLinks.push(link);
    }
  });

  // Build sections HTML
  let sectionsHTML = '';

  // Helper to render a single interaction section
  // Uses lookupId from outer scope to determine perspective
  function renderInteractionSection(link, sectionType) {
    const L = link.data || link;  // Link properties are directly on link object or in data

    // Use semantic source/target (biological direction) instead of D3's geometric source/target
    // For pathway-expanded nodes, use originalId (the actual protein name) instead of the pathway-prefixed ID
    let srcName = L.semanticSource || ((link.source && link.source.id) ? link.source.id : link.source);
    let tgtName = L.semanticTarget || ((link.target && link.target.id) ? link.target.id : link.target);
    // Strip pathway prefix if present (e.g., "TUBULIN@pathway_..." -> "TUBULIN")
    if (link.source && link.source.originalId) srcName = link.source.originalId;
    if (link.target && link.target.originalId) tgtName = link.target.originalId;
    // Also check for @pathway_ pattern in string IDs
    if (typeof srcName === 'string' && srcName.includes('@pathway_')) srcName = srcName.split('@')[0];
    if (typeof tgtName === 'string' && tgtName.includes('@pathway_')) tgtName = tgtName.split('@')[0];

    // PERSPECTIVE TRANSFORMATION for indirect interactors
    // When viewing an indirect interactor (e.g., ATM), show interaction from its perspective
    // Instead of "ATXN3 → PNKP", show "PNKP → ATM"
    const isIndirect = L.interaction_type === 'indirect';
    const upstream = L.upstream_interactor;
    const indirectTarget = L.primary || tgtName;
    const isViewingIndirectInteractor = isIndirect && lookupId === indirectTarget && lookupId !== SNAP.main;

    let displaySrc = srcName;
    let displayTgt = tgtName;

    if (isViewingIndirectInteractor && upstream) {
      // When viewing indirect interactor's modal, show: mediator → indirect_target
      displaySrc = upstream;
      displayTgt = indirectTarget;
    }

    const safeSrc = escapeHtml(displaySrc || '-');
    const safeTgt = escapeHtml(displayTgt || '-');

    // Determine arrow symbol
    // Support both query-relative AND absolute directions
    const direction = L.direction || link.direction || 'main_to_primary';
    let arrowSymbol = '↔';
    if (direction === 'bidirectional' || direction === 'undirected') {
      arrowSymbol = '↔';
    } else {
      // For all directed links (main_to_primary, primary_to_main, a_to_b, b_to_a),
      // the link source is the actor, so the arrow is always source -> target.
      arrowSymbol = '→';
    }

    // Type badge
    let typeBadgeHTML = '';
    if (sectionType === 'shared') {
      typeBadgeHTML = '<span class="mechanism-badge" style="background: #9333ea; color: white;">SHARED</span>';
    } else if (sectionType === 'indirect') {
      // Build chain path display for INDIRECT label
      // PERSPECTIVE-AWARE: Show relevant portion based on which protein we're viewing
      let chainDisplay = '';

      if (isViewingIndirectInteractor && upstream) {
        // Viewing indirect interactor (e.g., BCL2): show full chain "ATXN3 → PARK2 → BCL2"
        chainDisplay = `${escapeHtml(SNAP.main)} → ${escapeHtml(upstream)} → ${escapeHtml(indirectTarget)}`;
      } else {
        // Viewing from main protein's perspective: show full chain
        const functions = L.functions || [];
        const firstChainFunc = functions.find(f => f._context && f._context.type === 'chain' && f._context.chain);
        if (firstChainFunc && firstChainFunc._context.chain) {
          chainDisplay = buildFullChainPath(SNAP.main, firstChainFunc._context.chain, L);
        }

        // Fallback: use upstream_interactor if no chain found
        if (!chainDisplay && upstream) {
          chainDisplay = `${escapeHtml(SNAP.main)} → ${escapeHtml(upstream)} → ${escapeHtml(indirectTarget)}`;
        }
      }

      typeBadgeHTML = chainDisplay
        ? `<span class="mechanism-badge" style="background: #f59e0b; color: white;">${chainDisplay}</span>`
        : `<span class="mechanism-badge" style="background: #f59e0b; color: white;">INDIRECT</span>`;
    } else {
      typeBadgeHTML = '<span class="mechanism-badge" style="background: #10b981; color: white;">DIRECT</span>';
    }

    // Interaction title - use perspective-aware display names
    const interactionTitle = `${safeSrc} ${arrowSymbol} ${safeTgt}`;

    // Arrow type badge
    const arrow = L.arrow || link.arrow || 'binds';
    const normalizedArrow = arrow === 'activates' || arrow === 'activate' ? 'activates'
      : arrow === 'inhibits' || arrow === 'inhibit' ? 'inhibits'
        : arrow === 'regulates' || arrow === 'regulate' || arrow === 'modulates' ? 'regulates'
          : 'binds';
    const isDarkMode = document.body.classList.contains('dark-mode');
    const arrowColors = isDarkMode ? {
      'activates': { bg: '#065f46', text: '#a7f3d0', border: '#047857', label: 'ACTIVATES' },
      'inhibits': { bg: '#991b1b', text: '#fecaca', border: '#b91c1c', label: 'INHIBITS' },
      'regulates': { bg: '#92400e', text: '#fde68a', border: '#b45309', label: 'REGULATES' },
      'binds': { bg: '#5b21b6', text: '#ddd6fe', border: '#6d28d9', label: 'BINDS' }
    } : {
      'activates': { bg: '#d1fae5', text: '#047857', border: '#059669', label: 'ACTIVATES' },
      'inhibits': { bg: '#fee2e2', text: '#b91c1c', border: '#dc2626', label: 'INHIBITS' },
      'regulates': { bg: '#fef3c7', text: '#92400e', border: '#f59e0b', label: 'REGULATES' },
      'binds': { bg: '#ede9fe', text: '#6d28d9', border: '#7c3aed', label: 'BINDS' }
    };
    const colors = arrowColors[normalizedArrow];

    // Functions
    function deduplicateFunctions(functionArray) {
      if (!Array.isArray(functionArray)) return [];
      const seen = new Set();
      return functionArray.filter(fn => {
        if (!fn) return false;
        const key = `${fn.function || ''}|${fn.arrow || ''}|${fn.cellular_process || ''}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }

    const rawFunctions = Array.isArray(L.functions) ? L.functions : [];
    const functions = deduplicateFunctions(rawFunctions);

    // Determine protein names for function rendering
    // CRITICAL FIX: For indirect interactions viewed from the indirect interactor's perspective,
    // use the perspective-transformed display names (mediator → indirect) instead of (main → mediator)
    let functionMainProtein, functionInteractorProtein;
    if (isViewingIndirectInteractor && upstream) {
      // For ATM (indirect via PNKP): show functions as PNKP → ATM
      functionMainProtein = displaySrc;      // PNKP (the mediator)
      functionInteractorProtein = displayTgt; // ATM (the indirect target)
    } else {
      // Standard case: use the interaction's actual source/target (not SNAP.main)
      // This ensures BCL2's modal shows "PARK2 → BCL2" not "ATXN3 → PARK2"
      functionMainProtein = displaySrc;
      functionInteractorProtein = displayTgt;
    }

    let functionsHTML = '';
    if (functions.length > 0) {
      // Build pathway context for badge display (if in pathway mode)
      const pathwayContextForFunctions = currentPathwayId ? { id: currentPathwayId, name: pathwayLabel } : null;

      functionsHTML = functions.map(fn => {
        // Pass appropriate proteins for direction resolution based on interaction type
        // FIXED: Pass 'main_to_primary' as direction because functionMainProtein/functionInteractorProtein
        // are already resolved to biological source/target (displaySrc/displayTgt).
        // renderExpandableFunction's swap logic assumes mainProtein=SNAP.main, but here
        // mainProtein=displaySrc (already biological source), so we must prevent the swap.
        return renderExpandableFunction(fn, functionMainProtein, functionInteractorProtein, arrow, 'main_to_primary', pathwayContextForFunctions, L.step3_finalized_pathway);
      }).join('');
    } else {
      const emptyMessage = sectionType === 'shared'
        ? 'Shared interactions may not include context-specific functions.'
        : 'No functions associated with this interaction.';
      functionsHTML = `
        <div style="padding: var(--space-4); color: var(--color-text-secondary); font-style: italic;">
          ${emptyMessage}
        </div>
      `;
    }

    return `
      <div class="interaction-expandable-row" style="margin-bottom: 16px; border: 1px solid var(--color-border); border-radius: 8px; overflow: hidden; transition: all 0.2s ease;">
        <div class="interaction-row-header" style="padding: 12px 16px; background: var(--color-bg-secondary); display: flex; align-items: center; justify-content: space-between; gap: 12px; cursor: pointer; transition: background 0.2s;">
          <div style="display: flex; align-items: center; gap: 12px;">
            <div class="interaction-expand-icon" style="font-size: 12px; color: var(--color-text-secondary); width: 20px; transition: transform 0.2s;">▼</div>
            <span style="font-weight: 600; font-size: 14px;">${interactionTitle}</span>
            ${typeBadgeHTML}
            <span class="interaction-type-badge" style="display: inline-block; padding: 2px 8px; background: ${colors.bg}; color: ${colors.text}; border: 1px solid ${colors.border}; border-radius: 4px; font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.3px;">
              ${colors.label}
            </span>
          </div>
        </div>
        <div class="interaction-expanded-content" style="max-height: 0; opacity: 0; overflow: hidden; transition: max-height 0.3s ease, opacity 0.2s ease;">
          <div style="padding: 16px; border-top: 1px solid var(--color-border);">
            ${L.support_summary ? `
              <div style="margin-bottom: 16px;">
                <div class="modal-detail-label">SUMMARY</div>
                <div class="modal-detail-value">${escapeHtml(L.support_summary)}</div>
              </div>
            ` : ''}
            <div class="modal-functions-header" style="font-size: 16px; margin-bottom: 12px;">Biological Functions (${functions.length})</div>
            ${functionsHTML}
          </div>
        </div>
      </div>
    `;
  }

  // CRITICAL FIX (Issue #6): Enhanced section headers for visual distinction
  // Render all sections with prominent, color-coded headers
  if (directLinks.length > 0) {
    sectionsHTML += `<div class="modal-section-divider" style="margin: 24px 0 16px 0; padding: 12px 16px; background: linear-gradient(135deg, #dbeafe 0%, #e0e7ff 100%); border-left: 6px solid #3b82f6; border-radius: 8px; box-shadow: 0 2px 4px rgba(59,130,246,0.1);">
      <h3 style="margin: 0; font-size: 16px; font-weight: 700; color: #1e40af; text-transform: uppercase; letter-spacing: 1px; display: flex; align-items: center; gap: 8px;">
        <span style="display: inline-block; width: 8px; height: 8px; background: #3b82f6; border-radius: 50%;"></span>
        DIRECT INTERACTIONS (${directLinks.length})
      </h3>
    </div>`;
    directLinks.forEach(link => {
      sectionsHTML += renderInteractionSection(link, 'direct');
    });
  }

  if (indirectLinks.length > 0) {
    sectionsHTML += `<div class="modal-section-divider" style="margin: 24px 0 16px 0; padding: 12px 16px; background: linear-gradient(135deg, #fef3c7 0%, #fed7aa 100%); border-left: 6px solid #f59e0b; border-radius: 8px; box-shadow: 0 2px 4px rgba(245,158,11,0.1);">
      <h3 style="margin: 0; font-size: 16px; font-weight: 700; color: #92400e; text-transform: uppercase; letter-spacing: 1px; display: flex; align-items: center; gap: 8px;">
        <span style="display: inline-block; width: 8px; height: 8px; background: #f59e0b; border-radius: 50%;"></span>
        INDIRECT INTERACTIONS (${indirectLinks.length})
      </h3>
    </div>`;
    indirectLinks.forEach(link => {
      sectionsHTML += renderInteractionSection(link, 'indirect');
    });
  }

  if (sharedLinks.length > 0) {
    sectionsHTML += `<div class="modal-section-divider" style="margin: 24px 0 16px 0; padding: 12px 16px; background: linear-gradient(135deg, #f3e8ff 0%, #fae8ff 100%); border-left: 6px solid #9333ea; border-radius: 8px; box-shadow: 0 2px 4px rgba(147,51,234,0.1);">
      <h3 style="margin: 0; font-size: 16px; font-weight: 700; color: #581c87; text-transform: uppercase; letter-spacing: 1px; display: flex; align-items: center; gap: 8px;">
        <span style="display: inline-block; width: 8px; height: 8px; background: #9333ea; border-radius: 50%;"></span>
        SHARED INTERACTIONS (${sharedLinks.length})
      </h3>
    </div>`;
    sharedLinks.forEach(link => {
      sectionsHTML += renderInteractionSection(link, 'shared');
    });
  }

  // Expand/collapse footer
  // For pathway-expanded nodes, use lookupId for queries
  const isPathwayNode = !!clickedNode.pathwayId;
  const queryProteinId = lookupId;  // Use original protein name for queries
  const isMainProtein = lookupId === SNAP.main;
  const isExpanded = expanded.has(lookupId) || expanded.has(nodeId);
  const canExpand = (depthMap.get(lookupId) ?? depthMap.get(nodeId) ?? 1) < MAX_DEPTH;
  const hasInteractions = actualLinks.length > 0;

  let footerHTML = '';
  if (isMainProtein) {
    // Main protein: show single "Find New Interactions" button
    footerHTML = `
      <div class="modal-footer" style="border-top: 1px solid var(--color-border); padding: 16px; background: var(--color-bg-secondary);">
        <button onclick="handleQueryFromModal('${queryProteinId}')" class="btn-primary" style="padding: 8px 20px; background: #10b981; color: white; border: none; border-radius: 6px; font-weight: 500; cursor: pointer; font-size: 14px; font-family: var(--font-sans); transition: background 0.2s;">
          Find New Interactions
        </button>
      </div>
    `;
  } else if (isPathwayNode) {
    // Pathway-expanded node: only show Query button (no expand/collapse for pathway nodes)
    footerHTML = `
      <div class="modal-footer" style="border-top: 1px solid var(--color-border); padding: 16px; background: var(--color-bg-secondary);">
        <button onclick="handleQueryFromModal('${queryProteinId}')" class="btn-primary" style="padding: 8px 20px; background: #10b981; color: white; border: none; border-radius: 6px; font-weight: 500; cursor: pointer; font-size: 14px; font-family: var(--font-sans); transition: background 0.2s;">
          Query ${escapeHtml(queryProteinId)}
        </button>
      </div>
    `;
  } else {
    // Interactor: show conditional Expand + Query buttons
    footerHTML = `
      <div class="modal-footer" style="border-top: 1px solid var(--color-border); padding: 16px; background: var(--color-bg-secondary);">
        <div style="display: flex; gap: 12px; align-items: center; flex-wrap: wrap;">
          ${canExpand && !isExpanded && hasInteractions ? `
            <button onclick="handleExpandFromModal('${queryProteinId}')" class="btn-primary" style="padding: 8px 20px; background: #3b82f6; color: white; border: none; border-radius: 6px; font-weight: 500; cursor: pointer; font-size: 14px; font-family: var(--font-sans); transition: background 0.2s;">
              Expand
            </button>
          ` : ''}
          ${canExpand && !isExpanded && !hasInteractions ? `
            <button disabled style="padding: 8px 20px; background: #d1d5db; color: #6b7280; border: none; border-radius: 6px; font-weight: 500; font-size: 14px; cursor: not-allowed; font-family: var(--font-sans);">
              Expand (No data)
            </button>
          ` : ''}
          ${isExpanded ? `
            <button onclick="handleCollapseFromModal('${queryProteinId}')" class="btn-secondary" style="padding: 8px 20px; background: #ef4444; color: white; border: none; border-radius: 6px; font-weight: 500; cursor: pointer; font-size: 14px; font-family: var(--font-sans); transition: background 0.2s;">
              Collapse
            </button>
          ` : ''}
          <button onclick="handleQueryFromModal('${queryProteinId}')" class="btn-primary" style="padding: 8px 20px; background: #10b981; color: white; border: none; border-radius: 6px; font-weight: 500; cursor: pointer; font-size: 14px; font-family: var(--font-sans); transition: background 0.2s;">
            Query
          </button>
          ${!canExpand && !isExpanded ? `
            <div style="padding: 8px 20px; background: #f3f4f6; color: #6b7280; border-radius: 6px; font-size: 13px; font-family: var(--font-sans); font-style: italic;">
              Max depth reached (${MAX_DEPTH})
            </div>
          ` : ''}
        </div>
        <div style="margin-top: 12px; font-size: 12px; color: var(--color-text-secondary); font-family: var(--font-sans);">
          Expand uses existing data • Query finds new interactions
        </div>
      </div>
    `;
  }

  // Build modal title - show mediator relationship for indirect interactors
  let titleDisplay = nodeLabel;
  if (isIndirectNode && mediator) {
    // For indirect interactors, show the direct relationship: "PNKP → ATM"
    titleDisplay = `${mediator} → ${nodeLabel}`;
  }

  const modalTitle = `${escapeHtml(titleDisplay)} - Interactions (${actualLinks.length})`;

  // Assemble modal content with new sections:
  // 1. Pathway filter indicator (if filtering applied)
  // 2. Chain context banner (for indirect interactors)
  // 3. Interaction sections (direct, indirect, shared)
  // 4. Other pathways section (clickable tags)
  // 5. Footer (expand/collapse/query buttons)
  const modalContent = pathwayFilterIndicatorHTML + chainContextHTML + sectionsHTML + otherPathwaysHTML + footerHTML;

  openModal(modalTitle, modalContent);
}
