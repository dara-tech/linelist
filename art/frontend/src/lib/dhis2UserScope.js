function getDhis2BaseUrl() {
  if (typeof window === 'undefined') return '';
  const path = window.location.pathname || '';
  const appsIdx = path.indexOf('/api/apps/');
  if (appsIdx !== -1) {
    return path.substring(0, appsIdx);
  }
  return '';
}

function normalize(val) {
  return String(val || '')
    .trim()
    .toLowerCase();
}

export async function fetchDhis2UserScope() {
  const base = getDhis2BaseUrl();
  if (!base && typeof window !== 'undefined' && !window.location.pathname.includes('/api/apps/')) {
    return { isScoped: false };
  }

  try {
    const res = await fetch(
      `${base}/api/me.json?fields=id,username,displayName,authorities,organisationUnits[id,code,name,displayName,level],attributeValues[value,attribute[id,displayName,name]]`,
      {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      }
    );
    if (!res.ok) return { isScoped: false };
    const me = await res.json();

    const authorities = Array.isArray(me.authorities) ? me.authorities : [];
    const orgUnits = Array.isArray(me.organisationUnits) ? me.organisationUnits : [];
    let attrValues = Array.isArray(me.attributeValues) ? me.attributeValues : [];

    if (attrValues.length === 0 && me.id) {
      try {
        const userRes = await fetch(
          `${base}/api/users/${me.id}.json?fields=id,username,attributeValues[value,attribute[id,displayName,name]]`,
          {
            method: 'GET',
            credentials: 'include',
            headers: { Accept: 'application/json' },
          }
        );
        if (userRes.ok) {
          const userData = await userRes.json();
          attrValues = Array.isArray(userData.attributeValues) ? userData.attributeValues : [];
        }
      } catch {
        // ignore fallback error
      }
    }

    const mainDbsAttr = attrValues.find(
      (av) =>
        av.attribute &&
        (av.attribute.id === 'riceDbUzfol' ||
          normalize(av.attribute.displayName).includes('main_db') ||
          normalize(av.attribute.name).includes('main_db'))
    );
    const mainDbsId = mainDbsAttr?.value ? String(mainDbsAttr.value).trim() : null;

    // Superusers or national-level users (level 1) can see all sites
    const isSuperuser = authorities.includes('ALL');
    const hasNationalOu = orgUnits.some((ou) => ou.level === 1);
    if (isSuperuser || (hasNationalOu && !mainDbsId)) {
      return {
        isScoped: false,
        mainDbsId,
        user: { id: me.id, username: me.username, displayName: me.displayName },
      };
    }

    if (orgUnits.length === 0 && !mainDbsId) {
      return {
        isScoped: true,
        isUnmapped: true,
        mainDbsId: null,
        user: { id: me.id, username: me.username, displayName: me.displayName },
        orgUnits: [],
      };
    }

    return {
      isScoped: true,
      mainDbsId,
      user: { id: me.id, username: me.username, displayName: me.displayName },
      orgUnits,
    };
  } catch {
    return { isScoped: false };
  }
}

export function applyUserScopeToHierarchy(hierarchy, userScope) {
  if (!userScope?.isScoped) {
    return {
      scopedHierarchy: hierarchy,
      lockedFilters: {},
    };
  }

  if (userScope.isUnmapped) {
    return {
      scopedHierarchy: { provinces: [], ods: [], sites: [] },
      lockedFilters: { siteCode: '__UNMAPPED__' },
    };
  }

  if (userScope.mainDbsId) {
    if (!hierarchy?.sites?.length) {
      return {
        scopedHierarchy: { provinces: [], ods: [], sites: [] },
        lockedFilters: { siteCode: '__UNMAPPED__' },
      };
    }
    if (hierarchy.sites.length === 1) {
      return {
        scopedHierarchy: hierarchy,
        lockedFilters: {
          provinceId: String(hierarchy.sites[0].province_id || ''),
          odCode: String(hierarchy.sites[0].od_code || ''),
          siteCode: String(hierarchy.sites[0].site_code),
        },
      };
    }
    if (hierarchy.ods?.length === 1) {
      return {
        scopedHierarchy: hierarchy,
        lockedFilters: {
          provinceId: String(hierarchy.ods[0].province_id || ''),
          odCode: String(hierarchy.ods[0].od_code || ''),
        },
      };
    }
    if (hierarchy.provinces?.length === 1) {
      return {
        scopedHierarchy: hierarchy,
        lockedFilters: {
          provinceId: String(hierarchy.provinces[0].id || ''),
        },
      };
    }
    return {
      scopedHierarchy: hierarchy,
      lockedFilters: {},
    };
  }

  if (!userScope.orgUnits?.length) {
    return {
      scopedHierarchy: hierarchy,
      lockedFilters: {},
    };
  }

  const ouCodes = new Set(userScope.orgUnits.map((o) => normalize(o.code)).filter(Boolean));
  const ouNames = new Set(
    userScope.orgUnits
      .flatMap((o) => {
        const raw = [normalize(o.name), normalize(o.displayName)].filter(Boolean);
        const stripped = raw.map((n) => n.replace(/^\d+\.\s*/, '').trim()).filter(Boolean);
        return [...raw, ...stripped];
      })
      .filter(Boolean)
  );

  // 1. Match sites by code or name
  const matchedSites = (hierarchy.sites || []).filter(
    (s) => ouCodes.has(normalize(s.site_code)) || ouNames.has(normalize(s.site_name))
  );

  if (matchedSites.length > 0) {
    const allowedOdCodes = new Set(matchedSites.map((s) => s.od_code).filter(Boolean));
    const allowedProvIds = new Set(matchedSites.map((s) => s.province_id).filter(Boolean));
    const scopedOds = (hierarchy.ods || []).filter((od) => allowedOdCodes.has(od.od_code));
    const scopedProvinces = (hierarchy.provinces || []).filter((p) => allowedProvIds.has(p.id));

    return {
      scopedHierarchy: {
        provinces: scopedProvinces,
        ods: scopedOds,
        sites: matchedSites,
      },
      lockedFilters: {
        provinceId: matchedSites.length === 1 ? String(matchedSites[0].province_id || '') : '',
        odCode: matchedSites.length === 1 ? String(matchedSites[0].od_code || '') : '',
        siteCode: matchedSites.length === 1 ? String(matchedSites[0].site_code || '') : '',
      },
    };
  }

  // 2. Match ODs
  const matchedOds = (hierarchy.ods || []).filter(
    (od) =>
      ouCodes.has(normalize(od.od_code)) ||
      ouNames.has(normalize(od.name_en)) ||
      ouNames.has(normalize(od.name_kh))
  );

  if (matchedOds.length > 0) {
    const allowedOdCodes = new Set(matchedOds.map((od) => od.od_code));
    const allowedProvIds = new Set(matchedOds.map((od) => od.province_id));
    return {
      scopedHierarchy: {
        provinces: (hierarchy.provinces || []).filter((p) => allowedProvIds.has(p.id)),
        ods: matchedOds,
        sites: (hierarchy.sites || []).filter((s) => allowedOdCodes.has(s.od_code)),
      },
      lockedFilters: {
        provinceId: matchedOds.length === 1 ? String(matchedOds[0].province_id || '') : '',
        odCode: matchedOds.length === 1 ? String(matchedOds[0].od_code || '') : '',
      },
    };
  }

  // 3. Match Provinces
  const matchedProvs = (hierarchy.provinces || []).filter(
    (p) => ouNames.has(normalize(p.province_en)) || ouNames.has(normalize(p.province_kh))
  );

  if (matchedProvs.length > 0) {
    const allowedProvIds = new Set(matchedProvs.map((p) => p.id));
    return {
      scopedHierarchy: {
        provinces: matchedProvs,
        ods: (hierarchy.ods || []).filter((od) => allowedProvIds.has(od.province_id)),
        sites: (hierarchy.sites || []).filter((s) => allowedProvIds.has(s.province_id)),
      },
      lockedFilters: {
        provinceId: matchedProvs.length === 1 ? String(matchedProvs[0].id) : '',
      },
    };
  }

  return {
    scopedHierarchy: hierarchy,
    lockedFilters: {},
  };
}
