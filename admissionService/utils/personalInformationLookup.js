const { studenttype, gender, caste_master } = require('../models');

const LOOKUPS = {
  student_type: { model: studenttype, nameField: 'studenttype' },
  gender: { model: gender, nameField: 'gender_name' },
  cast: { model: caste_master, nameField: 'value' },
};

async function resolveLookupId(field, value) {
  if (value === undefined) return { skip: true };
  if (value === null || value === '') return { id: null };

  const text = String(value).trim();
  if (!text) return { id: null };

  if (/^\d+$/.test(text)) {
    return { id: Number(text) };
  }

  const { model, nameField } = LOOKUPS[field];
  const rows = await model.findAll({ attributes: ['id', nameField], raw: true });
  const match = rows.find(
    (row) => String(row[nameField] || '').trim().toLowerCase() === text.toLowerCase()
  );

  if (!match) {
    return { error: `Invalid ${field}: ${value}` };
  }

  return { id: match.id };
}

async function normalizePersonalLookupFields(payload) {
  const next = { ...payload };

  for (const field of Object.keys(LOOKUPS)) {
    if (!Object.prototype.hasOwnProperty.call(payload, field)) continue;

    const result = await resolveLookupId(field, payload[field]);
    if (result.error) return { error: result.error };
    if (!result.skip) next[field] = result.id;
  }

  return { data: next };
}

module.exports = {
  normalizePersonalLookupFields,
};
