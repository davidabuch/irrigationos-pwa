// Only the descriptive commissioning endpoint is reachable through this transport.
export async function commissioningNames({url, token, fetcher = fetch}, edit) {
  if (!url || !token) return {status: 503, body: {error: 'Commissioning unavailable'}};
  try {
    const base = new URL(url);
    if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password) throw Error();
    const endpoint = new URL(base.pathname.replace(/\/$/, '') + '/api/irrigationos/commissioning/names', base);
    const response = await fetcher(endpoint, {
      method: edit === undefined ? 'GET' : 'POST',
      headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
      ...(edit === undefined ? {} : {body: JSON.stringify(edit)}),
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return {
      status: [400, 409].includes(response.status) ? response.status : 503,
      body: {error: response.status === 409 ? 'Edit conflict; refresh before retrying' : 'Commissioning request rejected'},
    };
    const data = await response.json();
    if (edit !== undefined) {
      if (typeof data.display_name !== 'string') throw Error();
      return {status: 200, body: {display_name: data.display_name}};
    }
    if (!Array.isArray(data.zones)) throw Error();
    const zones = data.zones.filter(z => z && typeof z.property_id === 'string' &&
      typeof z.zone_id === 'string' && typeof z.display_name === 'string' &&
      Number.isInteger(z.controller_slot) && Number.isInteger(z.area_slot))
      .map(({property_id, zone_id, display_name, controller_slot, area_slot}) =>
        ({property_id, zone_id, display_name, controller_slot, area_slot}));
    return {status: 200, body: {zones}};
  } catch {
    return {status: 503, body: {error: 'Commissioning unavailable'}};
  }
}

export async function commissioningCreate({url, token, fetcher = fetch}, input) {
  if (!url || !token) return {status: 503, body: {error: 'Commissioning unavailable'}};
  try {
    const base = new URL(url);
    if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password) throw Error();
    const endpoint = new URL(base.pathname.replace(/\/$/, '') + '/api/irrigationos/commissioning/create', base);
    const response = await fetcher(endpoint, {
      method: 'POST',
      headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
      body: JSON.stringify(input),
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return {
      status: [400, 409].includes(response.status) ? response.status : 503,
      body: {error: 'Creation rejected; refresh before retrying'},
    };
    const {property_id, zone_id, controller_slot, area_slot, display_name} = await response.json();
    if (property_id !== 'property.primary' || zone_id !== 'zone.' + input.area_slot ||
        controller_slot !== 1 || area_slot !== input.area_slot || display_name !== input.display_name.trim()) throw Error();
    return {status: 200, body: {property_id, zone_id, controller_slot, area_slot, display_name}};
  } catch {
    return {status: 503, body: {error: 'Creation outcome unavailable; refresh before retrying'}};
  }
}
