export const states = {
  candidato: 'Candidato a alta',
  coincidencia_por_nombre: 'Coincidencia por nombre',
  posible_coincidencia: 'Posible coincidencia',
  sin_nombre_comercial: 'Sin nombre comercial',
} as const;

export type State = keyof typeof states;
export type Row = { id: string; name: string; activity: string; address: string; state: State; match: string; source: { edition: string; scian: string; locality: string; neighborhood: string; postalCode: string; latitude: string; longitude: string } };

export function parsePreparedDenue(input: string): Row[] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') + '\n';
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '"' && quoted && text[index + 1] === '"') {
      field += '"';
      index++;
    } else if (char === '"' && (quoted || field === '')) {
      quoted = !quoted;
    } else if (!quoted && (char === ',' || char === '\n')) {
      record.push(field.trim());
      field = '';
      if (char === '\n') {
        if (record.some(Boolean)) records.push(record);
        record = [];
      }
    } else {
      field += char;
    }
  }

  const [headers, ...rows] = records;
  const fields = ['denue_id', 'nombre_comercial', 'actividad_inegi', 'direccion', 'estado_revision', 'coincidencia_yajagon'];
  const indexes = fields.map((name) => headers?.indexOf(name) ?? -1);
  if (quoted || indexes.includes(-1) || !rows.length) throw new Error('Selecciona un CSV preparado del DENUE.');
  const sourceFields = ['edicion_fuente', 'codigo_scian', 'localidad', 'colonia', 'codigo_postal', 'latitud', 'longitud'];
  const sourceIndexes = sourceFields.map((name) => headers.indexOf(name));
  const ids = new Set<string>();
  return rows.map((values, index) => {
    const [id, name, activity, address, state, match] = indexes.map((column) => values[column]);
    if (values.length !== headers.length || !/^\d{1,20}$/.test(id) || ids.has(id) || !Object.hasOwn(states, state)) {
      throw new Error(`Revisa la fila ${index + 2}. Falta un dato válido o el identificador se repite.`);
    }
    ids.add(id);
    const [edition, scian, locality, neighborhood, postalCode, latitude, longitude] =
      sourceIndexes.map((column) => values[column] ?? '');
    return { id, name, activity, address, state: state as State, match,
      source: { edition, scian, locality, neighborhood, postalCode, latitude, longitude } };
  });
}
