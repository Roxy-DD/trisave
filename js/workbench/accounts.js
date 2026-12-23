'use strict';
const keys = ['c1', 'c2', 'c3'];
const cardImages = ['/cards/placeholder-daily.svg', '/cards/placeholder-backup.svg', '/cards/placeholder-savings.svg'];
function defaults() {
  return { c1: { name: '晨光卡', bank: '青禾示例银行', last4: '0123', image: cardImages[0] },
    c2: { name: '云杉卡', bank: '云杉示例银行', last4: '0456', image: cardImages[1] },
    c3: { name: '远山卡', bank: '星河示例银行', last4: '0789', image: cardImages[2] } };
}
function validate(profiles) {
  if (!profiles || typeof profiles !== 'object') throw new Error('账户信息无效');
  return Object.fromEntries(keys.map(k => {
    const p = profiles[k];
    if (!p || typeof p.name !== 'string' || !p.name.trim() || p.name.trim().length > 24
      || typeof p.bank !== 'string' || p.bank.length > 40) throw new Error('账户名称或机构名称无效');
    const last4 = p.last4 ?? '';
    if (typeof last4 !== 'string' || (last4 !== '' && !/^\d{4}$/.test(last4))) throw new Error('卡号尾号须为 4 位数字');
    const image = p.image || null;
    if (image !== null && !cardImages.includes(image) && (typeof image !== 'string' || image.length > 700000
      || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(image)))
      throw new Error('账户图片须为大小合适的 JPG、PNG 或 WebP');
    const themeColor = p.themeColor || null;
    if (themeColor !== null && (typeof themeColor !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(themeColor)))
      throw new Error('账户主题色须为六位十六进制颜色');
    return [k, { name: p.name.trim(), bank: p.bank.trim(), last4, image,
      ...(p.useDefaultArt === false ? { useDefaultArt: false } : {}), ...(themeColor ? { themeColor } : {}) }];
  }));
}
module.exports = { defaults, validate };
