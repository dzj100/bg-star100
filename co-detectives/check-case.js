#!/usr/bin/env node
/**
 * 合议侦探 · 案件数据校验
 * 用法：node co-detectives/check-case.js
 *
 * 校验内容：字段结构、ID 引用一致性、线索可达性、推理配对、结案答案自洽、资源文件缺失提示。
 */
'use strict';

const fs = require('fs');
const path = require('path');

fs.readdirSync(__dirname)
  .filter((f) => /^case-.*\.js$/.test(f))
  .sort()
  .forEach((f) => require(path.join(__dirname, f)));

const CASES = globalThis.CD_CASES || {};
const CASE_DIR = __dirname;
const EV_TYPES = new Set(['尸检', '现场', '物证', '书证', '证词']);

const errors = [];
const warnings = [];
const missingAssets = [];
let checkCount = 0;

function ok(cond, msg) {
  checkCount++;
  if (!cond) errors.push(msg);
  return !!cond;
}

function isStr(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function isInt(v) {
  return typeof v === 'number' && Number.isInteger(v);
}

function checkAsset(rel, owner) {
  if (!isStr(rel)) return;
  const abs = path.join(CASE_DIR, rel.replace(/^\/+/, ''));
  if (!fs.existsSync(abs)) {
    missingAssets.push({ rel, owner });
  }
}

function validateCase(c) {
  const P = `[${c.id || '?'}] `;
  const err = (m) => errors.push(P + m);

  /* ---------- 基础信息 ---------- */
  ok(isInt(c.schemaVersion), P + 'schemaVersion 应为整数');
  ok(isStr(c.id), P + '缺少 id');
  ok(isStr(c.title), P + '缺少 title');
  ok(isStr(c.subtitle), P + '缺少 subtitle');
  ok(isStr(c.intro), P + '缺少 intro');
  ok(isStr(c.era), P + '缺少 era');
  checkAsset(c.cover, 'cover');
  ok(c.players && isInt(c.players.min) && isInt(c.players.max)
    && c.players.min >= 1 && c.players.max >= c.players.min && c.players.max <= 4,
    P + 'players 应为 { min, max }，范围 1~4');
  ok(c.victim && isStr(c.victim.id) && isStr(c.victim.name) && isStr(c.victim.role),
    P + 'victim 字段不完整');
  if (c.victim) checkAsset(c.victim.portrait, 'victim.portrait');

  /* ---------- 身份 ---------- */
  const roleIds = new Set();
  if (!ok(Array.isArray(c.roles), P + 'roles 应为数组')) return;
  ok(c.roles.length === 4, P + `roles 应为 4 个，当前 ${c.roles.length}`);
  c.roles.forEach((r, i) => {
    ok(isStr(r.id), P + `roles[${i}] 缺少 id`);
    if (r.id) {
      ok(!roleIds.has(r.id), P + `roles id 重复: ${r.id}`);
      roleIds.add(r.id);
    }
    ok(isStr(r.name), P + `roles[${i}] 缺少 name`);
    ok(isStr(r.tagline), P + `roles[${i}] 缺少 tagline`);
    ok(isStr(r.briefing), P + `roles[${i}] 缺少 briefing`);
    ok(Array.isArray(r.privateNotes) && r.privateNotes.length > 0, P + `roles[${i}] 缺少 privateNotes`);
  });

  /* ---------- 时钟 ---------- */
  if (ok(c.clock && isInt(c.clock.budget) && c.clock.budget > 0, P + 'clock.budget 无效')) {
    ['search', 'question', 'move', 'wrongCode'].forEach((k) => {
      ok(isInt(c.clock.costs && c.clock.costs[k]) && c.clock.costs[k] > 0, P + `clock.costs.${k} 无效`);
    });
    ok(Array.isArray(c.clock.bands) && c.clock.bands.length > 0, P + 'clock.bands 为空');
    if (Array.isArray(c.clock.bands)) {
      let last = -Infinity;
      c.clock.bands.forEach((b, i) => {
        ok(isStr(b.grade), P + `clock.bands[${i}] 缺少 grade`);
        ok(typeof b.max === 'number' && b.max >= last, P + `clock.bands[${i}].max 应递增`);
        last = b.max;
      });
    }
  }

  /* ---------- 道具（密室扩展，可选） ---------- */
  if (c.mode !== undefined) {
    ok(c.mode === 'escape', P + `mode 非法: ${c.mode}`);
  }
  const itemIds = new Set();
  if (c.items !== undefined) {
    if (ok(Array.isArray(c.items), P + 'items 应为数组')) {
      c.items.forEach((it, ii) => {
        const ip = `items[${ii}](${it && it.id || '?'}) `;
        ok(it && isStr(it.id), P + ip + '缺少 id');
        if (it && isStr(it.id)) {
          ok(!itemIds.has(it.id), P + ip + 'id 重复');
          itemIds.add(it.id);
        }
        ok(it && isStr(it.name), P + ip + '缺少 name');
        ok(it && isStr(it.desc), P + ip + '缺少 desc');
        ok(it && isStr(it.icon), P + ip + '缺少 icon');
        if (it) checkAsset(it.image, `item ${it.id}`);
      });
    }
  }

  /* ---------- 地点与热点 ---------- */
  const locationMap = new Map();
  const hotspotMap = new Map();
  const hotspotEvidence = new Set();
  const hotspotEvidenceOwner = new Map();
  const hotspotRoles = new Set();
  const itemSources = new Map();
  const flagProducers = new Map();
  const escapeMode = c.mode === 'escape' || Array.isArray(c.doors);

  if (ok(Array.isArray(c.locations) && c.locations.length > 0, P + 'locations 为空')) {
    c.locations.forEach((loc, li) => {
      const lp = `locations[${li}](${loc.id || '?'}) `;
      ok(isStr(loc.id), P + lp + '缺少 id');
      if (loc.id) {
        ok(!locationMap.has(loc.id), P + lp + 'id 重复');
        locationMap.set(loc.id, loc);
      }
      ok(isStr(loc.name), P + lp + '缺少 name');
      ok(isStr(loc.desc), P + lp + '缺少 desc');
      checkAsset(loc.image, `location ${loc.id}`);

      let panoNodeIds = null;
      if (loc.panorama !== undefined) {
        if (ok(loc.panorama && typeof loc.panorama === 'object' && !Array.isArray(loc.panorama), P + lp + 'panorama 应为对象')) {
          panoNodeIds = new Set();
          const pz = loc.panorama;
          if (ok(Array.isArray(pz.nodes) && pz.nodes.length > 0, P + lp + 'panorama.nodes 为空')) {
            pz.nodes.forEach((n, ni) => {
              const np = lp + `panorama.nodes[${ni}](${n && n.id || '?'}) `;
              ok(n && isStr(n.id), P + np + '缺少 id');
              if (n && isStr(n.id)) {
                ok(!panoNodeIds.has(n.id), P + np + 'id 重复');
                panoNodeIds.add(n.id);
              }
              ok(n && isStr(n.image), P + np + '缺少 image');
              if (n) checkAsset(n.image, `location ${loc.id} panorama ${n.id}`);
              ok(n && isStr(n.label), P + np + '缺少 label');
            });
          }
          if (pz.walks !== undefined) {
            if (ok(Array.isArray(pz.walks), P + lp + 'panorama.walks 应为数组')) {
              pz.walks.forEach((w, wi) => {
                const wp = lp + `panorama.walks[${wi}](${w && w.id || '?'}) `;
                ok(w && isStr(w.id), P + wp + '缺少 id');
                ok(w && panoNodeIds.has(w.from), P + wp + `from 节点不存在: ${w && w.from}`);
                ok(w && panoNodeIds.has(w.to), P + wp + `to 节点不存在: ${w && w.to}`);
                ok(w && isStr(w.label), P + wp + '缺少 label');
                ok(w && typeof w.yaw === 'number' && w.yaw >= -180 && w.yaw <= 180, P + wp + 'yaw 应在 -180~180');
                ok(w && typeof w.pitch === 'number' && w.pitch >= -90 && w.pitch <= 90, P + wp + 'pitch 应在 -90~90');
              });
            }
          }
        }
      }

      if (!ok(Array.isArray(loc.hotspots) && loc.hotspots.length > 0, P + lp + 'hotspots 为空')) return;

      loc.hotspots.forEach((h, hi) => {
        const hp = `${lp}hotspot[${hi}](${h.id || '?'}) `;
        ok(isStr(h.id), P + hp + '缺少 id');
        if (h.id) {
          ok(!hotspotMap.has(h.id), P + hp + 'id 重复');
          hotspotMap.set(h.id, { location: loc.id, hotspot: h });
        }
        ok(isStr(h.name), P + hp + '缺少 name');
        ok(typeof h.x === 'number' && h.x >= 0 && h.x <= 1, P + hp + 'x 应在 0~1');
        ok(typeof h.y === 'number' && h.y >= 0 && h.y <= 1, P + hp + 'y 应在 0~1');
        ok(isStr(h.text), P + hp + '缺少 text');
        if (h.role !== null && h.role !== undefined) {
          ok(roleIds.has(h.role), P + hp + `未知 role: ${h.role}`);
          hotspotRoles.add(h.role);
        }
        if (h.item !== undefined && h.item !== null) {
          ok(isStr(h.item), P + hp + 'item 应为字符串');
          if (isStr(h.item)) {
            ok(itemIds.has(h.item), P + hp + `item 引用不存在的道具: ${h.item}`);
            const arr = itemSources.get(h.item) || [];
            arr.push(`${loc.id}/${h.id}`);
            itemSources.set(h.item, arr);
          }
        }
        if (h.requiresItem !== undefined && h.requiresItem !== null) {
          ok(isStr(h.requiresItem), P + hp + 'requiresItem 应为字符串');
          if (isStr(h.requiresItem)) {
            ok(itemIds.has(h.requiresItem), P + hp + `requiresItem 引用不存在的道具: ${h.requiresItem}`);
          }
          ok(isStr(h.lockedText), P + hp + 'requiresItem 缺少 lockedText');
        }
        if (h.flag !== undefined && h.flag !== null) {
          ok(isStr(h.flag), P + hp + 'flag 应为字符串');
          if (isStr(h.flag)) {
            const arr = flagProducers.get(h.flag) || [];
            arr.push(`${loc.id}/${h.id}`);
            flagProducers.set(h.flag, arr);
          }
        }
        if (h.pano !== undefined && h.pano !== null) {
          if (ok(panoNodeIds !== null, P + hp + '配置了 pano 但地点缺少合法 panorama')) {
            ok(h.pano && typeof h.pano === 'object', P + hp + 'pano 应为对象');
            if (h.pano && typeof h.pano === 'object') {
              ok(panoNodeIds.has(h.pano.node), P + hp + `pano.node 不存在: ${h.pano.node}`);
              ok(typeof h.pano.yaw === 'number' && h.pano.yaw >= -180 && h.pano.yaw <= 180,
                P + hp + 'pano.yaw 应在 -180~180');
              ok(typeof h.pano.pitch === 'number' && h.pano.pitch >= -90 && h.pano.pitch <= 90,
                P + hp + 'pano.pitch 应在 -90~90');
            }
          }
        } else if (loc.panorama !== undefined) {
          ok(false, P + hp + '缺少 pano 坐标');
        }
        const hasEv = h.evidence !== undefined && h.evidence !== null;
        const hasPuzzle = !!h.puzzle;
        ok(!(hasEv && hasPuzzle), P + hp + '同时配置 evidence 与 puzzle');
        if (hasEv) {
          ok(isStr(h.evidence), P + hp + 'evidence 应为字符串');
          ok(!hotspotEvidence.has(h.evidence), P + hp + `evidence 重复产出: ${h.evidence}`);
          hotspotEvidence.add(h.evidence);
          hotspotEvidenceOwner.set(h.evidence, { kind: 'hotspot', location: loc.id, hotspot: h.id });
        }
        if (hasPuzzle) {
          const pz = h.puzzle;
          ok(pz.type === 'code', P + hp + 'puzzle.type 目前仅支持 code');
          ok(isStr(pz.code) && /^\d+$/.test(pz.code), P + hp + 'puzzle.code 应为数字字符串');
          ok(isInt(pz.length) && pz.code && pz.code.length === pz.length, P + hp + 'puzzle.length 与 code 长度不符');
          ok(isStr(pz.hint), P + hp + 'puzzle 缺少 hint');
          ok(isStr(pz.failText), P + hp + 'puzzle 缺少 failText');
          ok(isStr(pz.reward), P + hp + 'puzzle 缺少 reward');
          if (isStr(pz.reward)) {
            ok(!hotspotEvidence.has(pz.reward), P + hp + `puzzle reward 重复产出: ${pz.reward}`);
            hotspotEvidence.add(pz.reward);
            hotspotEvidenceOwner.set(pz.reward, { kind: 'hotspot', location: loc.id, hotspot: h.id });
          }
        }
      });
    });
  }

  /* ---------- 密室扩展：道具来源 / 出口 / 门禁 / 截止 flag ---------- */
  itemIds.forEach((id) => {
    const arr = itemSources.get(id) || [];
    ok(arr.length > 0, P + `道具未被任何热点产出: ${id}`);
    ok(arr.length <= 1, P + `道具被多个热点重复产出: ${id}（${arr.join(', ')}）`);
  });

  if (Array.isArray(c.locations)) {
    c.locations.forEach((loc, li) => {
      const lp = `locations[${li}](${loc.id || '?'}) `;
      if (loc.exits !== undefined) {
        if (ok(Array.isArray(loc.exits), P + lp + 'exits 应为数组')) {
          loc.exits.forEach((e, ei) => {
            ok(locationMap.has(e), P + lp + `exits[${ei}] 地点不存在: ${e}`);
          });
        }
      }
      if (escapeMode) {
        ok(Array.isArray(loc.exits) && loc.exits.length > 0, P + lp + 'exits 为空');
      }
    });
  }

  const doorMap = new Map();
  const consumedBy = new Map();
  if (c.doors !== undefined) {
    if (ok(Array.isArray(c.doors), P + 'doors 应为数组')) {
      c.doors.forEach((d, di) => {
        const dp = `doors[${di}](${d && d.id || '?'}) `;
        ok(d && isStr(d.id), P + dp + '缺少 id');
        if (d && isStr(d.id)) {
          ok(!doorMap.has(d.id), P + dp + 'id 重复');
          doorMap.set(d.id, d);
        }
        ok(d && isStr(d.name), P + dp + '缺少 name');
        ok(d && locationMap.has(d.at), P + dp + `at 地点不存在: ${d && d.at}`);
        const conn = d && d.connects;
        ok(conn && locationMap.has(conn.from) && locationMap.has(conn.to), P + dp + 'connects.from/to 地点不存在');
        ok(d && isStr(d.lockedText), P + dp + '缺少 lockedText');
        if (d && ok(Array.isArray(d.steps) && d.steps.length > 0, P + dp + 'steps 为空')) {
          const stepFlags = new Set();
          let codeSteps = 0;
          d.steps.forEach((s, si) => {
            const sp = dp + `steps[${si}] `;
            ok(s && (s.type === 'useItem' || s.type === 'code'), P + sp + `type 非法: ${s && s.type}`);
            if (!s) return;
            ok(isStr(s.flag), P + sp + '缺少 flag');
            if (isStr(s.flag)) {
              ok(!stepFlags.has(s.flag), P + sp + `flag 重复: ${s.flag}`);
              stepFlags.add(s.flag);
            }
            if (s.type === 'useItem') {
              ok(itemIds.has(s.item), P + sp + `item 不存在: ${s.item}`);
              ok(isStr(s.text), P + sp + '缺少 text');
              ok(typeof s.consume === 'boolean', P + sp + 'consume 应为布尔值');
              if (s.consume === true && itemIds.has(s.item)) {
                const arr = consumedBy.get(s.item) || [];
                arr.push(`${d.id}#${si}`);
                consumedBy.set(s.item, arr);
              }
            } else if (s.type === 'code') {
              codeSteps++;
              ok(isStr(s.code) && /^\d+$/.test(s.code), P + sp + 'code 应为数字字符串');
              ok(isInt(s.length) && isStr(s.code) && s.code.length === s.length, P + sp + 'length 与 code 长度不符');
              ok(isStr(s.hint), P + sp + '缺少 hint');
              ok(isStr(s.failText), P + sp + '缺少 failText');
            }
          });
          ok(codeSteps === 1, P + dp + `应恰有 1 个 code 步骤，当前 ${codeSteps}`);
          if (codeSteps === 1) {
            const last = d.steps[d.steps.length - 1];
            ok(last && last.type === 'code' && last.flag === 'open', P + dp + '最后一步应为 flag=open 的 code 步骤');
          }
        }
      });
    }
    consumedBy.forEach((arr, itemId) => {
      ok(arr.length <= 1, P + `道具被多个门禁步骤消耗: ${itemId}（${arr.join(', ')}）`);
    });
  }

  if (c.clock && c.clock.deadline !== undefined) {
    ok(isInt(c.clock.deadline) && c.clock.deadline > 0, P + 'clock.deadline 应为正整数');
    ok(isStr(c.clock.deadlineFlag), P + 'clock.deadline 缺少 deadlineFlag');
    if (isStr(c.clock.deadlineFlag)) {
      ok(flagProducers.has(c.clock.deadlineFlag), P + `clock.deadlineFlag 没有热点产出: ${c.clock.deadlineFlag}`);
    }
  }

  /* ---------- 嫌疑人 ---------- */
  const suspectIds = new Set();
  if (ok(Array.isArray(c.suspects) && c.suspects.length > 0, P + 'suspects 为空')) {
    c.suspects.forEach((s, si) => {
      const sp = `suspects[${si}](${s.id || '?'}) `;
      ok(isStr(s.id), P + sp + '缺少 id');
      if (s.id) {
        ok(!suspectIds.has(s.id), P + sp + 'id 重复');
        suspectIds.add(s.id);
      }
      ok(isStr(s.name), P + sp + '缺少 name');
      ok(isStr(s.role), P + sp + '缺少 role');
      ok(isStr(s.summary), P + sp + '缺少 summary');
      ok(isStr(s.alibi), P + sp + '缺少 alibi');
      checkAsset(s.portrait, `suspect ${s.id}`);
    });
  }

  /* ---------- 证物 ---------- */
  const evidenceMap = new Map();
  if (ok(Array.isArray(c.evidences) && c.evidences.length > 0, P + 'evidences 为空')) {
    c.evidences.forEach((ev, ei) => {
      const ep = `evidences[${ei}](${ev.id || '?'}) `;
      ok(isStr(ev.id), P + ep + '缺少 id');
      if (ev.id) {
        ok(!evidenceMap.has(ev.id), P + ep + 'id 重复');
        evidenceMap.set(ev.id, ev);
      }
      ok(EV_TYPES.has(ev.type), P + ep + `type 非法: ${ev.type}`);
      ok(isStr(ev.name), P + ep + '缺少 name');
      ok(isStr(ev.summary), P + ep + '缺少 summary');
      ok(isStr(ev.detail), P + ep + '缺少 detail');
      ok(Array.isArray(ev.tags) && ev.tags.length > 0, P + ep + '缺少 tags');
      checkAsset(ev.image, `evidence ${ev.id}`);

      const src = ev.source || {};
      if (src.kind === 'hotspot') {
        const loc = locationMap.get(src.location);
        const hEntry = hotspotMap.get(src.hotspot);
        ok(!!loc, P + ep + `source.location 不存在: ${src.location}`);
        ok(!!hEntry, P + ep + `source.hotspot 不存在: ${src.hotspot}`);
        if (loc && hEntry) {
          ok(hEntry.location === src.location, P + ep + 'source.location 与热点所在地点不一致');
          const owner = hotspotEvidenceOwner.get(ev.id);
          ok(!!owner, P + ep + '没有热点产出该证物');
          if (owner) {
            ok(owner.kind === 'hotspot' && owner.location === src.location && owner.hotspot === src.hotspot,
              P + ep + 'source 与热点产出关系不一致');
          }
        }
      } else if (src.kind === 'interrogation') {
        const it = (c.interrogations || []).find((x) => x.id === src.interrogation);
        ok(!!it, P + ep + `source.interrogation 不存在: ${src.interrogation}`);
        if (it) {
          ok(it.suspect === src.suspect, P + ep + 'source.suspect 与问话嫌疑人不一致');
          ok(it.reveals === ev.id, P + ep + '问话 reveals 未指向该证物');
        }
      } else {
        err(P + ep + `source.kind 非法: ${src.kind}`);
      }
    });
  }

  // 反向：热点产出 / 问话揭示 必须对应到已登记的证物
  hotspotEvidence.forEach((evId) => {
    if (!evidenceMap.has(evId)) err(P + `热点产出未登记的证物: ${evId}`);
  });

  /* ---------- 问话 ---------- */
  const interrogationMap = new Map();
  const interrogationReveals = new Map();
  const suspectHasInterrogation = new Set();
  if (ok(Array.isArray(c.interrogations) && c.interrogations.length > 0, P + 'interrogations 为空')) {
    c.interrogations.forEach((it, ii) => {
      const ip = `interrogations[${ii}](${it.id || '?'}) `;
      ok(isStr(it.id), P + ip + '缺少 id');
      if (it.id) {
        ok(!interrogationMap.has(it.id), P + ip + 'id 重复');
        interrogationMap.set(it.id, it);
      }
      ok(suspectIds.has(it.suspect), P + ip + `未知 suspect: ${it.suspect}`);
      if (suspectIds.has(it.suspect)) suspectHasInterrogation.add(it.suspect);
      ok(it.role === null || roleIds.has(it.role), P + ip + `未知 role: ${it.role}`);
      ok(Array.isArray(it.requires), P + ip + 'requires 应为数组');
      if (Array.isArray(it.requires)) {
        it.requires.forEach((r) => {
          ok(evidenceMap.has(r), P + ip + `requires 引用了不存在的证物: ${r}`);
        });
      }
      ok(isStr(it.prompt), P + ip + '缺少 prompt');
      ok(isStr(it.response), P + ip + '缺少 response');
      if (it.reveals !== null && it.reveals !== undefined) {
        ok(evidenceMap.has(it.reveals), P + ip + `reveals 引用了不存在的证物: ${it.reveals}`);
        ok(!interrogationReveals.has(it.reveals), P + ip + `reveals 证物重复: ${it.reveals}`);
        if (it.reveals) interrogationReveals.set(it.reveals, it.id);
      }
    });
  }
  suspectIds.forEach((sid) => {
    if (!suspectHasInterrogation.has(sid)) err(P + `嫌疑人 ${sid} 没有任何问话`);
  });
  interrogationReveals.forEach((itId, evId) => {
    const ev = evidenceMap.get(evId);
    if (!ev) {
      err(P + `问话 ${itId} 揭示未登记的证物: ${evId}`);
      return;
    }
    const src = ev.source || {};
    ok(src.kind === 'interrogation' && src.interrogation === itId,
      P + `问话 ${itId} 与证物 ${evId} 的 source 不对应`);
  });

  /* ---------- 线索可达性（4 身份始终可由 1~4 人持有，故身份门禁不阻断可达） ---------- */
  const reachable = new Set(hotspotEvidence);
  let changed = true;
  while (changed) {
    changed = false;
    (c.interrogations || []).forEach((it) => {
      if (!it.reveals || reachable.has(it.reveals)) return;
      const reqs = Array.isArray(it.requires) ? it.requires : [];
      if (reqs.every((r) => reachable.has(r))) {
        reachable.add(it.reveals);
        changed = true;
      }
    });
  }
  evidenceMap.forEach((ev, evId) => {
    if (!reachable.has(evId)) {
      err(P + `证物不可达（来源/前置链断裂）: ${evId} ${ev.name}`);
    }
  });

  /* ---------- 推理配对 ---------- */
  const inferenceIds = new Set();
  const pairSeen = new Map();
  if (Array.isArray(c.inferences)) {
    c.inferences.forEach((inf, ii) => {
      const np = `inferences[${ii}](${inf.id || '?'}) `;
      ok(isStr(inf.id), P + np + '缺少 id');
      if (inf.id) {
        ok(!inferenceIds.has(inf.id), P + np + 'id 重复');
        inferenceIds.add(inf.id);
      }
      ok(isStr(inf.text), P + np + '缺少 text');
      ok(isStr(inf.tag), P + np + '缺少 tag');
      ok(Array.isArray(inf.pair) && inf.pair.length === 2, P + np + 'pair 应为 2 项数组');
      if (Array.isArray(inf.pair) && inf.pair.length === 2) {
        const [a, b] = inf.pair;
        ok(a !== b, P + np + 'pair 不能是同一证物');
        ok(evidenceMap.has(a), P + np + `pair 引用了不存在的证物: ${a}`);
        ok(evidenceMap.has(b), P + np + `pair 引用了不存在的证物: ${b}`);
        if (a && b) {
          const key = [a, b].sort().join('|');
          ok(!pairSeen.has(key), P + np + `推理配对重复: ${key}（与 ${pairSeen.get(key)}）`);
          pairSeen.set(key, inf.id);
        }
      }
    });
  } else {
    err(P + '缺少 inferences 数组');
  }

  /* ---------- 解答与结案表 ---------- */
  const sol = c.solution || {};
  ok(suspectIds.has(sol.culprit), P + `solution.culprit 不存在: ${sol.culprit}`);
  ok(evidenceMap.has(sol.weaponEvidence), P + `solution.weaponEvidence 不存在: ${sol.weaponEvidence}`);
  ok(Array.isArray(sol.keyEvidence) && sol.keyEvidence.length > 0, P + 'solution.keyEvidence 为空');
  (sol.keyEvidence || []).forEach((eid) => {
    ok(evidenceMap.has(eid), P + `solution.keyEvidence 引用了不存在的证物: ${eid}`);
  });
  ok(isStr(sol.truthSummary), P + '缺少 solution.truthSummary');

  const qMap = new Map();
  if (ok(Array.isArray(sol.questions) && sol.questions.length > 0, P + 'solution.questions 为空')) {
    sol.questions.forEach((q, qi) => {
      const qp = `questions[${qi}](${q.id || '?'}) `;
      ok(isStr(q.id), P + qp + '缺少 id');
      if (q.id) {
        ok(!qMap.has(q.id), P + qp + 'id 重复');
        qMap.set(q.id, q);
      }
      ok(isStr(q.title), P + qp + '缺少 title');
      ok(q.type === 'single' || q.type === 'multi', P + qp + `type 非法: ${q.type}`);
      const optionKeys = new Set();
      if (ok(Array.isArray(q.options) && q.options.length >= 2, P + qp + 'options 不足 2 个')) {
        q.options.forEach((opt, oi) => {
          ok(isStr(opt.key), P + qp + `options[${oi}] 缺少 key`);
          ok(isStr(opt.label), P + qp + `options[${oi}] 缺少 label`);
          if (opt.key) {
            ok(!optionKeys.has(opt.key), P + qp + `option key 重复: ${opt.key}`);
            optionKeys.add(opt.key);
          }
        });
      }
      if (q.type === 'single') {
        ok(isStr(q.answer) && optionKeys.has(q.answer), P + qp + `answer 不在选项中: ${q.answer}`);
      } else if (q.type === 'multi') {
        const ans = q.answer;
        ok(Array.isArray(ans) && ans.length > 0, P + qp + 'multi answer 应为非空数组');
        if (Array.isArray(ans)) {
          ok(new Set(ans).size === ans.length, P + qp + 'multi answer 有重复项');
          ans.forEach((k) => ok(optionKeys.has(k), P + qp + `answer 不在选项中: ${k}`));
        }
      }
    });
  }

  const crossChecks = [
    ['culprit', 'culprit', sol.culprit],
    ['weapon', 'weaponOption', sol.weaponOption],
    ['lockedRoom', 'lockedRoomOption', sol.lockedRoomOption],
    ['motive', 'motiveOption', sol.motiveOption],
    ['timeTrick', 'timeTrickOption', sol.timeTrickOption]
  ];
  crossChecks.forEach(([qid, field, expected]) => {
    const q = qMap.get(qid);
    if (!q) {
      err(P + `结案表缺少题目: ${qid}`);
      return;
    }
    ok(q.answer === expected, P + `结案题 ${qid} 答案与 solution.${field} 不一致`);
  });
  const keQ = qMap.get('keyEvidence');
  if (keQ && Array.isArray(keQ.answer) && Array.isArray(sol.keyEvidence)) {
    const a = keQ.answer.slice().sort().join(',');
    const b = sol.keyEvidence.slice().sort().join(',');
    ok(a === b, P + '结案题 keyEvidence 答案与 solution.keyEvidence 不一致');
  }

  /* ---------- 密室可达性（道具 → 门禁 → 地点 → 证物 / flag） ---------- */
  if (c.startLocation !== undefined) {
    ok(locationMap.has(c.startLocation), P + `startLocation 不存在: ${c.startLocation}`);
  }
  if (escapeMode) {
    ok(isStr(c.startLocation) && locationMap.has(c.startLocation), P + 'escape 案件缺少合法 startLocation');
    const startId = c.startLocation && locationMap.has(c.startLocation)
      ? c.startLocation
      : (c.locations && c.locations[0] && c.locations[0].id);
    const reachedLocs = new Set();
    if (startId) reachedLocs.add(startId);
    const collectedItems = new Set();
    const collectedFlags = new Set();
    const collectedHotspots = new Set();
    const escHotspotEvidence = new Set();
    const openedDoors = new Set();
    let escChanged = true;
    while (escChanged) {
      escChanged = false;
      Array.from(reachedLocs).forEach((locId) => {
        const loc = locationMap.get(locId);
        if (!loc) return;
        (loc.hotspots || []).forEach((h) => {
          if (!h || !h.id || collectedHotspots.has(h.id)) return;
          if (h.requiresItem && !collectedItems.has(h.requiresItem)) return;
          collectedHotspots.add(h.id);
          escChanged = true;
          if (h.item && !collectedItems.has(h.item)) {
            collectedItems.add(h.item);
            escChanged = true;
          }
          if (h.flag && !collectedFlags.has(h.flag)) {
            collectedFlags.add(h.flag);
            escChanged = true;
          }
          if (h.evidence) escHotspotEvidence.add(h.evidence);
          if (h.puzzle && h.puzzle.reward) escHotspotEvidence.add(h.puzzle.reward);
        });
      });
      (c.doors || []).forEach((d) => {
        if (!d || !d.connects || openedDoors.has(d.id)) return;
        const from = d.connects.from;
        const to = d.connects.to;
        if (!reachedLocs.has(from) || reachedLocs.has(to)) return;
        let canOpen = true;
        (d.steps || []).forEach((s) => {
          if (s && s.type === 'useItem' && !collectedItems.has(s.item)) canOpen = false;
        });
        if (!canOpen) return;
        openedDoors.add(d.id);
        reachedLocs.add(to);
        escChanged = true;
      });
      Array.from(reachedLocs).forEach((locId) => {
        const loc = locationMap.get(locId);
        if (!loc || !Array.isArray(loc.exits)) return;
        loc.exits.forEach((e) => {
          if (!locationMap.has(e) || reachedLocs.has(e)) return;
          const blocked = (c.doors || []).some((d) => d && d.connects && !openedDoors.has(d.id)
            && ((d.connects.from === locId && d.connects.to === e)
              || (d.connects.from === e && d.connects.to === locId)));
          if (blocked) return;
          reachedLocs.add(e);
          escChanged = true;
        });
      });
    }

    itemIds.forEach((id) => {
      ok(collectedItems.has(id), P + `道具在密室流程中无法获得: ${id}`);
    });
    locationMap.forEach((loc, locId) => {
      ok(reachedLocs.has(locId), P + `地点在密室流程中不可达: ${locId} ${loc.name}`);
    });
    hotspotMap.forEach((entry, hid) => {
      if (reachedLocs.has(entry.location)) {
        ok(collectedHotspots.has(hid), P + `热点在密室流程中不可达: ${entry.location}/${hid}`);
      }
    });

    const escReachableEv = new Set(escHotspotEvidence);
    let evChanged = true;
    while (evChanged) {
      evChanged = false;
      (c.interrogations || []).forEach((it) => {
        if (!it || !it.reveals || escReachableEv.has(it.reveals)) return;
        const reqs = Array.isArray(it.requires) ? it.requires : [];
        if (reqs.every((r) => escReachableEv.has(r))) {
          escReachableEv.add(it.reveals);
          evChanged = true;
        }
      });
    }
    evidenceMap.forEach((ev, evId) => {
      ok(escReachableEv.has(evId), P + `证物在密室流程中不可达: ${evId} ${ev.name}`);
    });

    if (sol.requireFlags !== undefined) {
      if (ok(Array.isArray(sol.requireFlags), P + 'solution.requireFlags 应为数组')) {
        sol.requireFlags.forEach((f) => {
          ok(isStr(f), P + 'solution.requireFlags 含空值');
          if (isStr(f)) {
            ok(flagProducers.has(f), P + `solution.requireFlags 无热点产出: ${f}`);
            ok(collectedFlags.has(f), P + `solution.requireFlags 在密室流程中无法获得: ${f}`);
          }
        });
      }
    }
  } else if (sol.requireFlags !== undefined) {
    ok(Array.isArray(sol.requireFlags), P + 'solution.requireFlags 应为数组');
  }

  /* ---------- 时间线 ---------- */
  if (ok(Array.isArray(c.timeline) && c.timeline.length > 0, P + 'timeline 为空')) {
    c.timeline.forEach((t, ti) => {
      ok(isStr(t.time), P + `timeline[${ti}] 缺少 time`);
      ok(isStr(t.text), P + `timeline[${ti}] 缺少 text`);
    });
  }

  /* ---------- 评分 ---------- */
  const sc = c.scoring || {};
  ['questionScore', 'timeScore', 'evidenceScore'].forEach((k) => {
    ok(typeof sc[k] === 'number' && sc[k] >= 0, P + `scoring.${k} 无效`);
  });
  if (ok(Array.isArray(sc.gradeBands) && sc.gradeBands.length > 0, P + 'scoring.gradeBands 为空')) {
    let last = Infinity;
    sc.gradeBands.forEach((b, bi) => {
      ok(isStr(b.grade), P + `scoring.gradeBands[${bi}] 缺少 grade`);
      ok(typeof b.min === 'number' && b.min <= last, P + `scoring.gradeBands[${bi}].min 应递减`);
      last = b.min;
    });
  }

  /* ---------- 统计输出 ---------- */
  const hotspotCount = Array.from(hotspotMap.values()).length;
  const gatedHotspots = Array.from(hotspotMap.values()).filter((x) => x.hotspot.role).length;
  const testimonyCount = Array.from(evidenceMap.values()).filter((e) => e.type === '证词').length;
  console.log(`案件：${c.title}（${c.id}）`);
  console.log(`  地点 ${locationMap.size} · 热点 ${hotspotCount}（身份限定 ${gatedHotspots}）· 嫌疑人 ${suspectIds.size}`);
  console.log(`  证物 ${evidenceMap.size}（其中证词 ${testimonyCount}）· 问话 ${interrogationMap.size} · 推理配对 ${inferenceIds.size}`);
  console.log(`  结案题 ${qMap.size} · 时间线 ${(c.timeline || []).length} 条`);
  const panoLocCount = Array.from(locationMap.values()).filter((l) => l.panorama).length;
  if (escapeMode || itemIds.size > 0 || panoLocCount > 0) {
    console.log(`  密室扩展：道具 ${itemIds.size} · 门禁 ${doorMap.size} · 全景地点 ${panoLocCount}`);
  }
  console.log(`  可达证物 ${reachable.size}/${evidenceMap.size}`);
  console.log(`  身份门禁热点分布：${Array.from(hotspotRoles).map((r) => `${r}=${Array.from(hotspotMap.values()).filter((x) => x.hotspot.role === r).length}`).join(' ') || '无'}`);
}

const ids = Object.keys(CASES);
if (ids.length === 0) {
  errors.push('未加载到任何案件（CD_CASES 为空）');
} else {
  ids.forEach((id) => validateCase(CASES[id]));
}

/* ---------- 汇总 ---------- */
console.log('');
if (missingAssets.length > 0) {
  console.log(`资源待生成（${missingAssets.length} 张，暂不影响校验通过）：`);
  missingAssets.forEach((m) => console.log(`  - ${m.rel}  (${m.owner})`));
  console.log('');
}
if (warnings.length > 0) {
  console.log(`警告（${warnings.length}）：`);
  warnings.forEach((w) => console.log(`  ! ${w}`));
  console.log('');
}
if (errors.length > 0) {
  console.log(`校验失败：${errors.length} 个错误（共 ${checkCount} 项检查）`);
  errors.forEach((e, i) => console.log(`  ${i + 1}. ${e}`));
  process.exit(1);
}
console.log(`校验通过：${checkCount} 项检查，0 错误，${missingAssets.length} 张资源待生成。`);
