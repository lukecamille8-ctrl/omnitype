/**
 * OmniType Declarative Skill Manifest Validator & Executor (Section 17)
 */
import { runLocalTransform } from './transform.mjs';

export function validateSkillManifest(manifest) {
  const required = ['id', 'name', 'version', 'description', 'author', 'license', 'input_types', 'output_type', 'permissions', 'local_only', 'steps'];
  const missing = required.filter((k) => manifest?.[k] === undefined || manifest?.[k] === null);
  if (missing.length) {
    return { valid: false, errors: [`Missing required fields: ${missing.join(', ')}`] };
  }
  if (!Array.isArray(manifest.steps) || manifest.steps.length === 0) {
    return { valid: false, errors: ['Skill must declare at least one step.'] };
  }
  return { valid: true, errors: [] };
}

export function executeSkill(manifest, inputText, grantedPermissions = []) {
  const validation = validateSkillManifest(manifest);
  if (!validation.valid) {
    throw new Error(`Invalid skill manifest: ${validation.errors.join('; ')}`);
  }
  const missingPerms = (manifest.permissions || []).filter((p) => !grantedPermissions.includes(p));
  if (missingPerms.length) {
    return {
      status: 'permission_required',
      missingPermissions: missingPerms,
      output: null,
      trace: [],
    };
  }

  let current = inputText;
  const trace = [];
  for (const step of manifest.steps) {
    const res = runLocalTransform(step.action, current, step.options || {});
    current = res.text;
    trace.push({ action: step.action, note: res.note, output: current });
  }
  return {
    status: 'completed',
    missingPermissions: [],
    output: current,
    trace,
  };
}
