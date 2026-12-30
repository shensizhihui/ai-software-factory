'use strict';
const { GateError } = require('../domain/stateMachine');

/** 人物卡自定义：显示名 / 中英文标签 / 头像（上传 dataURL / 预设 / 文字）。 */
const PRESET_AVATARS = ['fox', 'cat', 'owl', 'robot', 'star', 'wave'];
class ProfileService {
  constructor(store) { this.store = store; }
  get() { return this.store.db.profile; }
  update(input = {}) {
    const p = this.store.db.profile;
    if (input.displayName !== undefined) p.displayName = String(input.displayName).slice(0, 40) || 'You';
    if (input.taglineZh !== undefined) p.taglineZh = String(input.taglineZh).slice(0, 80);
    if (input.taglineEn !== undefined) p.taglineEn = String(input.taglineEn).slice(0, 80);
    if (input.avatarType !== undefined) {
      if (!['upload', 'preset', 'text'].includes(input.avatarType)) throw new GateError('头像类型无效', 'BAD_AVATAR', 400);
      p.avatarType = input.avatarType;
    }
    if (input.avatarValue !== undefined) {
      const v = String(input.avatarValue);
      if (p.avatarType === 'upload' && v && (!v.startsWith('data:image/') || v.length > 400000)) {
        throw new GateError('上传头像须为图片且小于约 300KB', 'BAD_AVATAR', 400);
      }
      if (p.avatarType === 'preset' && v && !PRESET_AVATARS.includes(v)) throw new GateError('预设头像无效', 'BAD_AVATAR', 400);
      p.avatarValue = v.slice(0, 400000);
    }
    if (input.avatarColor !== undefined) p.avatarColor = String(input.avatarColor).slice(0, 16);
    this.store.save(); return p;
  }
}
module.exports = { ProfileService, PRESET_AVATARS };
