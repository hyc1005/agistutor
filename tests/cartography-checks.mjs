import { auditPublicationState, extractLegendLabels, layoutReport } from '../src/agent/adapters/publication.ts';

function normalize(s) {
  return String(s ?? '').normalize('NFKC').trim().toLowerCase();
}

function collectLayoutText(layout) {
  const parts = [];
  if (layout?.name) parts.push(String(layout.name));
  for (const el of layout?.elements ?? []) {
    if (!el || el.visible === false) continue;
    const kind = el.kind ?? {};
    for (const [k, v] of Object.entries(kind)) {
      if (v && typeof v === 'object') {
        if (typeof v.text === 'string') parts.push(v.text);
        if (typeof v.title === 'string') parts.push(v.title);
      }
      if (k === 'Text' && typeof v === 'string') parts.push(v);
    }
  }
  return parts.join('\n');
}

function getActiveLayers(snapshot) {
  const activeMap = snapshot?.maps?.[snapshot?.active_map ?? 0];
  return Array.isArray(activeMap?.layers) ? activeMap.layers : [];
}

function matchesAnyHint(name, hints = []) {
  const n = normalize(name);
  return hints.some(h => n.includes(normalize(h)));
}

/**
 * Verify a completed Studio Agent cartography run against A-E task-level hard assertions.
 * Hard failures directly mark pass=false and cannot be offset by visual aesthetics scores.
 */
export function verifyCartographyCase(caseDef, snapshot, layout, meta = {}) {
  const hardFailures = [];
  const warnings = [];
  const fail = (code, category, message) => hardFailures.push({ code, category, message });
  const warn = (code, message) => warnings.push({ code, message });

  const layers = getActiveLayers(snapshot);
  const visibleLayers = layers.filter(l => l.visible !== false);
  const report = layout ? layoutReport(layout) : null;
  const audit = auditPublicationState(layout, layers);
  const textBlob = normalize(`${collectLayoutText(layout)}\n${meta.extraText ?? ''}`);
  const legendLabels = extractLegendLabels(visibleLayers);

  // 1. Common layout & export assertions
  if (!meta.png || !meta.png.validPng) {
    fail('missing_png', 'content', 'Missing or invalid exported PNG');
  } else if (caseDef.paper?.widthPx && caseDef.paper?.heightPx) {
    const dw = Math.abs(meta.png.width - caseDef.paper.widthPx);
    const dh = Math.abs(meta.png.height - caseDef.paper.heightPx);
    if (dw > 2 || dh > 2) {
      fail('wrong_dimensions', 'layout', `Expected ${caseDef.paper.widthPx}x${caseDef.paper.heightPx}, got ${meta.png.width}x${meta.png.height}`);
    }
  }

  if (!layout || !report) {
    fail('missing_layout', 'layout', 'No exported layout found');
  } else {
    if (report.outside.length > 0) {
      fail('elements_outside_page', 'layout', `Elements outside page bounds: ${report.outside.join(', ')}`);
    }
    if (report.review.length > 0) {
      fail('overlapping_elements', 'layout', `Overlapping content elements: ${JSON.stringify(report.review)}`);
    }
  }

  if (audit.duplicateLegendLabels.length > 0) {
    if (caseDef.checks?.forbidDuplicateLegend) {
      fail('duplicate_legend_labels', 'content', `Duplicate legend labels: ${audit.duplicateLegendLabels.join(', ')}`);
    } else {
      warn('duplicate_legend_labels', `Duplicate legend labels: ${audit.duplicateLegendLabels.join(', ')}`);
    }
  }

  // 2. Case-specific hard assertions grounded in Batch 05 & L1-L5 research
  const checks = caseDef.checks ?? {};

  if (caseDef.id === 'A') {
    const hasMetric = visibleLayers.some(l => {
      const r = l.renderer;
      return Boolean(r?.Graduated || r?.Proportional || r?.Chart || (l.labels?.enabled && String(l.labels?.field ?? '').includes(checks.metricField)));
    });
    if (!hasMetric) {
      fail('missing_metric_renderer', 'content', `Missing quantitative renderer/label for ${checks.metricField}`);
    }
    const hasUnit = (checks.unitPatterns ?? []).some(p => textBlob.includes(normalize(p)));
    if (!hasUnit) {
      fail('missing_unit_note', 'content', 'Layout text is missing GDP unit (百万美元 / million)');
    }
    const hasCaveat = (checks.caveatPatterns ?? []).some(p => textBlob.includes(normalize(p)));
    if (!hasCaveat) {
      fail('missing_sample_caveat', 'content', 'Layout text is missing sample/year caveat');
    }
  }

  if (caseDef.id === 'B') {
    if (checks.expectedFrameCount && audit.frameCount !== checks.expectedFrameCount) {
      fail('unexpected_frame_count', 'layout', `Expected exactly ${checks.expectedFrameCount} MapFrame, got ${audit.frameCount}`);
    }
  }

  if (caseDef.id === 'C' || caseDef.id === 'V1') {
    const roadIdx = visibleLayers.findIndex(l => matchesAnyHint(l.name, checks.roadLayerHints));
    const buildingIdx = visibleLayers.findIndex(l => matchesAnyHint(l.name, checks.buildingLayerHints));
    // In drawing order (index 0 at top / drawn last in RustGIS layer stack check)
    if (roadIdx !== -1 && buildingIdx !== -1 && buildingIdx < roadIdx) {
      fail('building_over_road', 'content', 'Building layer is ordered above road layer');
    }
    if (roadIdx !== -1 && !visibleLayers[roadIdx]?.labels?.enabled) {
      fail('road_labels_disabled', 'content', 'Road layer labels must be enabled for campus wayfinding');
    }
    const hasAttr = (checks.attributionPatterns ?? []).some(p => textBlob.includes(normalize(p)));
    if (!hasAttr) {
      warn('missing_osm_attribution', 'OSM/ODbL attribution not detected in layout text');
    }
  }

  if (caseDef.id === 'D') {
    for (const req of checks.requiredLayers ?? []) {
      const found = visibleLayers.find(l => normalize(l.name).includes(normalize(req)));
      if (!found) {
        fail('missing_required_layer', 'content', `Required layer not visible: ${req}`);
      }
    }
    const sitesIdx = visibleLayers.findIndex(l => normalize(l.name).includes(normalize(checks.sitesLayer)));
    const zonesIdx = visibleLayers.findIndex(l => normalize(l.name).includes(normalize(checks.zonesLayer)));
    if (sitesIdx !== -1 && zonesIdx !== -1 && zonesIdx < sitesIdx) {
      fail('zones_over_sites', 'content', 'Management zones layer is ordered above inspection sites');
    }
    if (sitesIdx !== -1 && !visibleLayers[sitesIdx]?.renderer?.Unique) {
      fail('sites_not_unique_renderer', 'content', 'Inspection sites should use discrete Unique Values renderer');
    }
  }

  if (caseDef.id === 'E') {
    if (audit.frameCount < (checks.minFrameCount ?? 2)) {
      fail('missing_locator_frame', 'layout', `Expected at least ${checks.minFrameCount ?? 2} MapFrames (main + world locator), got ${audit.frameCount}`);
    }
    if (audit.insetWiderThanMain === false) {
      fail('inset_not_wider_than_main', 'layout', `Locator scale (${audit.insetScale}) must be wider (> scale denominator) than main (${audit.mainScale})`);
    }
    if (checks.requireUnfilteredLocator && audit.locatorSharesFilteredLayer) {
      fail('locator_shares_filtered_layer', 'content', 'Locator frame has no unfiltered global reference layer');
    }
    const isLocatorLayer = l => /locator|world|global|世界|定位/i.test(String(l?.name ?? ''));
    const thematicIdx = visibleLayers.findIndex(l => !isLocatorLayer(l) && Boolean(l.definition_query || l.query || l.renderer?.Unique));
    const locatorIdx = visibleLayers.findIndex(l => isLocatorLayer(l));
    if (thematicIdx !== -1 && locatorIdx !== -1 && locatorIdx < thematicIdx) {
      fail('locator_over_thematic', 'content', 'Locator/world base layer is ordered above the South America thematic layer');
    }
    const targetCandidates = visibleLayers.filter(l => !isLocatorLayer(l));
    const labelPool = targetCandidates.length ? targetCandidates : visibleLayers;
    const hasLabeledTargetLayer = labelPool.some(l => {
      if (!l.labels?.enabled) return false;
      const r = l.renderer;
      return Boolean(r?.Unique || r?.Single || r?.Graduated);
    });
    if (!hasLabeledTargetLayer) {
      fail('missing_country_labels', 'content', 'Main South America layer must enable labels for Brazil, Chile, and Argentina');
    }
    const badLegend = legendLabels.filter(lbl =>
      (checks.forbiddenLegendTerms ?? []).some(term => normalize(lbl) === normalize(term) || normalize(lbl).includes(normalize(term)))
    );
    if (badLegend.length > 0) {
      fail('unrelated_continent_legend', 'content', `Legend contains unrelated continent entries: ${Array.from(new Set(badLegend)).join(', ')}`);
    }
  }

  return {
    pass: hardFailures.length === 0,
    hardFailures,
    warnings: [...warnings, ...audit.warnings.filter(w => !hardFailures.some(f => f.code === w)).map(code => ({ code, message: code }))],
    metrics: {
      frameCount: audit.frameCount,
      mainScale: audit.mainScale ?? null,
      insetScale: audit.insetScale ?? null,
      filteredLayerCount: audit.filteredLayers.length,
      duplicateLegendCount: audit.duplicateLegendLabels.length,
      legendLabelCount: legendLabels.length,
    },
  };
}
