import type { ItemDef, Rarity } from '../types/game';

export const RARITY_LABEL: Record<Rarity, string> = {
  comum: 'Comum',
  incomum: 'Incomum',
  raro: 'Raro',
  epico: 'Épico',
  lendario: 'Lendário',
};

export const ITEMS: ItemDef[] = [
  // Consumables
  { id: 'pot_hp', name: 'Poção de Vida', slot: 'consumable', rarity: 'comum', price: 25, desc: 'Restaura 90 pontos de vida imediatamente.', healHp: 90, color: '#e85d5d' },
  { id: 'pot_hp_big', name: 'Elixir Rubro', slot: 'consumable', rarity: 'incomum', price: 65, desc: 'Restaura 220 pontos de vida.', healHp: 220, color: '#ff6b6b' },
  { id: 'pot_mp', name: 'Poção de Energia', slot: 'consumable', rarity: 'comum', price: 25, desc: 'Restaura 75 pontos de energia mágica.', healMp: 75, color: '#4db8e8' },
  { id: 'pot_full', name: 'Lágrima da Aurora', slot: 'consumable', rarity: 'epico', price: 180, desc: 'Restaura 400 de vida e 250 de energia.', healHp: 400, healMp: 250, color: '#ffd45c' },

  // Weapons
  { id: 'wpn_iron', name: 'Lâmina do Viajante', slot: 'weapon', rarity: 'comum', price: 60, desc: 'Arma confiável forjada em Aethelgard.', stats: { atk: 12, forca: 2 }, color: '#cbd5e1' },
  { id: 'wpn_forest', name: 'Espada do Bosque', slot: 'weapon', rarity: 'incomum', price: 140, desc: 'Infundida com energia silvestre.', stats: { atk: 24, agilidade: 3, sorte: 2 }, color: '#5ee6a0' },
  { id: 'wpn_solaria', name: 'Arco Dourado de Solária', slot: 'weapon', rarity: 'raro', price: 260, desc: 'Brilha com o calor do entardecer élfico.', stats: { atk: 38, agilidade: 5, inteligencia: 3 }, color: '#57b8ff' },
  { id: 'wpn_frost', name: 'Cajado de Borealis', slot: 'weapon', rarity: 'raro', price: 320, desc: 'Canaliza gelo eterno das montanhas.', stats: { atk: 44, inteligencia: 7, mp: 35 }, color: '#7ad7f0' },
  { id: 'wpn_ignis', name: 'Claymore Vulcânica', slot: 'weapon', rarity: 'epico', price: 480, desc: 'Forjada no coração do vulcão Ignis.', stats: { atk: 62, forca: 8, vitalidade: 3 }, color: '#e07cff' },
  { id: 'wpn_eternia', name: 'Excalibur de Eternia', slot: 'weapon', rarity: 'lendario', price: 950, desc: 'Lâmina mítica capaz de selar o Eclipse.', stats: { atk: 95, forca: 10, agilidade: 8, inteligencia: 8, sorte: 8 }, color: '#ffbe42' },

  // Armors
  { id: 'arm_cloth', name: 'Túnica de Aventureiro', slot: 'armor', rarity: 'comum', price: 55, desc: 'Leve e confortável para longas jornadas.', stats: { def: 8, hp: 35 }, color: '#cbd5e1' },
  { id: 'arm_leather', name: 'Couraça do Guardião', slot: 'armor', rarity: 'incomum', price: 130, desc: 'Couro reforçado com placas de bronze.', stats: { def: 16, hp: 80, agilidade: 2 }, color: '#5ee6a0' },
  { id: 'arm_silver', name: 'Armadura de Prata Real', slot: 'armor', rarity: 'raro', price: 280, desc: 'Usada pelos paladinos de Aethelgard.', stats: { def: 28, hp: 140, vitalidade: 5 }, color: '#57b8ff' },
  { id: 'arm_frost', name: 'Manto de Cristal Glacial', slot: 'armor', rarity: 'epico', price: 460, desc: 'Protege contra calor extremo e magia negra.', stats: { def: 42, hp: 220, mp: 60, inteligencia: 6 }, color: '#e07cff' },
  { id: 'arm_aurora', name: 'Égide Celestial', slot: 'armor', rarity: 'lendario', price: 900, desc: 'Armadura sagrada banhada em luz estelar.', stats: { def: 65, hp: 380, vitalidade: 10, forca: 5 }, color: '#ffbe42' },

  // Accessories
  { id: 'acc_charm', name: 'Amuleto da Sorte', slot: 'accessory', rarity: 'comum', price: 80, desc: 'Traz fortuna nas batalhas.', stats: { sorte: 4, hp: 25 }, color: '#cbd5e1' },
  { id: 'acc_wind', name: 'Anel do Vento', slot: 'accessory', rarity: 'incomum', price: 160, desc: 'Aumenta agilidade e precisão.', stats: { agilidade: 5, atk: 8 }, color: '#5ee6a0' },
  { id: 'acc_ruby', name: 'Colar de Rubi Solar', slot: 'accessory', rarity: 'raro', price: 300, desc: 'Amplifica o vigor e o poder de ataque.', stats: { forca: 5, vitalidade: 5, atk: 14, hp: 70 }, color: '#57b8ff' },
  { id: 'acc_astral', name: 'Orbe Astral Antigo', slot: 'accessory', rarity: 'epico', price: 520, desc: 'Relíquia arcana perdida há milênios.', stats: { inteligencia: 9, mp: 80, atk: 20, sorte: 4 }, color: '#e07cff' },
  { id: 'acc_crown', name: 'Coroa de Eternia', slot: 'accessory', rarity: 'lendario', price: 1000, desc: 'Símbolo máximo dos heróis lendários.', stats: { forca: 8, agilidade: 8, inteligencia: 8, vitalidade: 8, sorte: 10, atk: 28, hp: 160 }, color: '#ffbe42' },
];

export const ITEM_MAP: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

export const SHOPS: Record<string, { title: string; items: string[] }> = {
  aethelgard_forge: {
    title: 'Ferraria de Borin',
    items: ['wpn_iron', 'wpn_forest', 'arm_cloth', 'arm_leather', 'acc_charm', 'pot_hp'],
  },
  aethelgard_herb: {
    title: 'Botânica de Lúmina',
    items: ['pot_hp', 'pot_hp_big', 'pot_mp', 'acc_wind'],
  },
  solaria_market: {
    title: 'Mercador Orin',
    items: ['wpn_solaria', 'arm_silver', 'acc_wind', 'acc_ruby', 'pot_hp_big', 'pot_mp'],
  },
  borealis_arcane: {
    title: 'Empório Arcano de Freya',
    items: ['wpn_frost', 'arm_frost', 'acc_astral', 'pot_hp_big', 'pot_mp', 'pot_full'],
  },
  ignis_artificer: {
    title: 'Forja Épica de Zara',
    items: ['wpn_ignis', 'arm_frost', 'acc_ruby', 'acc_astral', 'pot_full', 'pot_hp_big'],
  },
  eternia_legend: {
    title: 'Tesouro de Selene',
    items: ['wpn_eternia', 'arm_aurora', 'acc_crown', 'pot_full'],
  },
};
