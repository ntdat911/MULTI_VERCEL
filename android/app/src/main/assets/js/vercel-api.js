// Vercel REST API Client - 100% Client-Side with Native CORS support
const VercelApi = (() => {
  const BASE_URL = 'https://api.vercel.com';

  function normalizeToken(token) {
    if (!token) return '';
    token = token.trim();
    if (token.includes('_vercel_jwt=')) {
      const match = token.match(/_vercel_jwt=([^;]+)/);
      if (match && match[1]) return match[1].trim();
    }
    return token;
  }

  function getHeaders(token) {
    const clean = normalizeToken(token);
    return {
      Authorization: `Bearer ${clean}`,
      'Content-Type': 'application/json',
    };
  }

  async function verifyToken(token) {
    try {
      const res = await fetch(`${BASE_URL}/v2/user`, {
        headers: getHeaders(token),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        return {
          valid: false,
          error: err.error?.message || `Lỗi xác thực (HTTP ${res.status})`,
        };
      }

      const data = await res.json();
      const user = {
        id: data.user.id,
        email: data.user.email,
        name: data.user.name || data.user.username,
        username: data.user.username,
      };

      // Lấy teams nếu có
      let teams = [];
      try {
        const teamRes = await fetch(`${BASE_URL}/v2/teams`, {
          headers: getHeaders(token),
        });
        if (teamRes.ok) {
          const teamData = await teamRes.json();
          teams = (teamData.teams || []).map((t) => ({
            id: t.id,
            slug: t.slug,
            name: t.name,
          }));
        }
      } catch (e) {
        console.warn('Không thể tải danh sách teams:', e);
      }

      return { valid: true, user, teams };
    } catch (err) {
      return { valid: false, error: err.message || 'Không thể kết nối tới Vercel API' };
    }
  }

  async function fetchAllProjects(token) {
    const verifyRes = await verifyToken(token);
    if (!verifyRes.valid) {
      throw new Error(verifyRes.error || 'Token/Cookie không hợp lệ hoặc đã hết hạn.');
    }

    const teams = verifyRes.teams || [];
    const allProjects = [];

    // 1. Tải dự án cá nhân (Personal)
    try {
      const personalProjects = await fetchProjects(token, null);
      personalProjects.forEach((p) => {
        p.scopeType = 'personal';
        p.scopeName = 'Cá nhân';
        allProjects.push(p);
      });
    } catch (e) {
      console.warn('Lỗi tải dự án cá nhân:', e);
    }

    // 2. Tải dự án của từng Team
    for (const t of teams) {
      try {
        const teamProjects = await fetchProjects(token, t.id);
        teamProjects.forEach((p) => {
          p.scopeType = 'team';
          p.scopeId = t.id;
          p.scopeName = t.name || t.slug;
          allProjects.push(p);
        });
      } catch (e) {
        console.warn(`Lỗi tải dự án team ${t.name}:`, e);
      }
    }

    return {
      projects: allProjects,
      teams: teams,
      user: verifyRes.user,
    };
  }

  async function fetchProjects(token, teamId) {
    const query = new URLSearchParams({ limit: '100' });
    if (teamId) query.set('teamId', teamId);

    const res = await fetch(`${BASE_URL}/v9/projects?${query.toString()}`, {
      headers: getHeaders(token),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Lỗi tải dự án (HTTP ${res.status})`);
    }

    const data = await res.json();
    const rawProjects = data.projects || [];
    const projects = [];

    for (const p of rawProjects) {
      let domains = [];

      // Trích xuất domains từ production alias
      if (Array.isArray(p.targets?.production?.alias)) {
        domains = p.targets.production.alias;
      } else if (Array.isArray(p.latestDeployments?.[0]?.alias)) {
        domains = p.latestDeployments[0].alias;
      }

      // Nếu alias rỗng, gọi endpoint lấy domains của project
      if (domains.length === 0) {
        try {
          const domUrl = new URL(`${BASE_URL}/v9/projects/${p.id}/domains`);
          if (teamId) domUrl.searchParams.set('teamId', teamId);
          const domRes = await fetch(domUrl.toString(), { headers: getHeaders(token) });
          if (domRes.ok) {
            const domData = await domRes.json();
            domains = (domData.domains || []).map((d) => d.name);
          }
        } catch (e) {
          // ignore
        }
      }

      // Thử lấy nhanh Web Analytics nếu có
      let analytics = { enabled: false, pageviews: 0, visitors: 0 };
      try {
        analytics = await fetchAnalytics(token, p.id, teamId, 7);
      } catch (e) {
        // ignore analytics error
      }

      projects.push({
        id: p.id,
        name: p.name,
        framework: p.framework || 'Node.js',
        updatedAt: p.updatedAt || Date.now(),
        domains,
        teamId: teamId || null,
        analyticsEnabled: analytics.enabled,
        analytics: analytics.enabled
          ? {
              pageviews: analytics.pageviews,
              visitors: analytics.visitors,
              timeseries: analytics.timeseries,
            }
          : null,
      });
    }

    return projects;
  }

  async function fetchAnalytics(token, projectId, teamId, days = 7) {
    const toDate = new Date();
    const fromDate = new Date();
    fromDate.setDate(toDate.getDate() - days);

    const from = fromDate.toISOString();
    const to = toDate.toISOString();

    const query = new URLSearchParams({
      projectId,
      from,
      to,
      environment: 'production',
    });
    if (teamId) query.set('teamId', teamId);

    try {
      const statsUrl = `${BASE_URL}/v1/web-analytics/stats?${query.toString()}`;
      const res = await fetch(statsUrl, { headers: getHeaders(token) });

      if (!res.ok) {
        return { enabled: false, pageviews: 0, visitors: 0 };
      }

      const data = await res.json();
      const pageviews = Number(data.pageviews?.value || data.pageviews || 0);
      const visitors = Number(data.visitors?.value || data.visitors || 0);

      // Kéo thêm timeseries
      let timeseries = [];
      try {
        const tsUrl = `${BASE_URL}/v1/web-analytics/timeseries?${query.toString()}`;
        const tsRes = await fetch(tsUrl, { headers: getHeaders(token) });
        if (tsRes.ok) {
          const tsData = await tsRes.json();
          timeseries = (tsData.data || []).map((item) => ({
            date: item.key || item.date || item.timestamp,
            pageviews: item.pageviews || item.views || 0,
            visitors: item.visitors || item.devices || 0,
          }));
        }
      } catch (e) {
        // ignore timeseries error
      }

      return {
        enabled: true,
        pageviews,
        visitors,
        timeseries,
      };
    } catch (e) {
      return { enabled: false, pageviews: 0, visitors: 0 };
    }
  }

  return { verifyToken, fetchProjects, fetchAnalytics, fetchAllProjects };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = VercelApi;
}
