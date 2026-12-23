/**
 * @file Seasonal color palettes for the procedural Retro Faceted map tileset.
 */
// --- Logic Section ---

import type { MapSeason } from './protocol';

export interface RetroSeasonPalette {
  fieldBase: string;
  fieldBlade1: string;
  fieldBlade2: string;
  blossom?: string;
  brushBase: string;
  brushMid: string;
  brushTop: string;
  forestBase: string;
  forestLeft: string;
  forestRight: string;
  hillsBase: string;
  hillsSide: string;
  hillsTop: string;
  mtnBase: string;
  mtnLeft: string;
  mtnRight: string;
  mtnCap: string;
  roadBg: string;
  roadCurb: string;
  roadFill: string;
  roadHighlight: string;
  shallow: string;
  water: string;
  rapids: string;
}

export const RETRO_SEASON_PALETTES: Readonly<Record<MapSeason, RetroSeasonPalette>> = {
  spring: {
    fieldBase: '#3d7a47',
    fieldBlade1: '#6bc474',
    fieldBlade2: '#8ee094',
    blossom: '#f9a8d4',
    brushBase: '#2f6139',
    brushMid: '#488f54',
    brushTop: '#76d180',
    forestBase: '#1d4a31',
    forestLeft: '#56bf78',
    forestRight: '#31804c',
    hillsBase: '#4c6639',
    hillsSide: '#638a49',
    hillsTop: '#8cc468',
    mtnBase: '#313d4a',
    mtnLeft: '#8094a8',
    mtnRight: '#4a5969',
    mtnCap: '#e2ecf5',
    roadBg: '#3a6e42',
    roadCurb: '#7a704c',
    roadFill: '#c9ba93',
    roadHighlight: '#ded1ad',
    shallow: '#2e8a78',
    water: '#105c94',
    rapids: '#1874b5',
  },
  summer: {
    fieldBase: '#4d6629',
    fieldBlade1: '#738f3d',
    fieldBlade2: '#8ca84d',
    brushBase: '#38471f',
    brushMid: '#52632b',
    brushTop: '#70853a',
    forestBase: '#1b3620',
    forestLeft: '#478c4f',
    forestRight: '#2b5e32',
    hillsBase: '#634f24',
    hillsSide: '#8a6f33',
    hillsTop: '#bfa04e',
    mtnBase: '#303640',
    mtnLeft: '#788494',
    mtnRight: '#4a5361',
    mtnCap: '#a3b0bf',
    roadBg: '#465726',
    roadCurb: '#7a6845',
    roadFill: '#c2a66e',
    roadHighlight: '#d4bf90',
    shallow: '#2e7368',
    water: '#0d4a7a',
    rapids: '#135d96',
  },
  autumn: {
    fieldBase: '#4e6138',
    fieldBlade1: '#6e8750',
    fieldBlade2: '#86a364',
    brushBase: '#4e6138',
    brushMid: '#94532b',
    brushTop: '#cf7c3a',
    forestBase: '#4e6138',
    forestLeft: '#e07b39',
    forestRight: '#9c4322',
    hillsBase: '#4e6138',
    hillsSide: '#8c6e38',
    hillsTop: '#cfa855',
    mtnBase: '#4e6138',
    mtnLeft: '#858d99',
    mtnRight: '#525963',
    mtnCap: '#cad1db',
    roadBg: '#4e6138',
    roadCurb: '#785e3a',
    roadFill: '#c7ae79',
    roadHighlight: '#d9c391',
    shallow: '#316e66',
    water: '#0f4c7a',
    rapids: '#155c91',
  },
  winter: {
    fieldBase: '#9fb0bf',
    fieldBlade1: '#dce6f0',
    fieldBlade2: '#f1f5f9',
    brushBase: '#7c8f9e',
    brushMid: '#a6b8c7',
    brushTop: '#e2ebf5',
    forestBase: '#435866',
    forestLeft: '#dce6f0',
    forestRight: '#688294',
    hillsBase: '#8a9aad',
    hillsSide: '#b8c7d6',
    hillsTop: '#f1f5f9',
    mtnBase: '#384657',
    mtnLeft: '#b8c7d9',
    mtnRight: '#5d7087',
    mtnCap: '#f8fafc',
    roadBg: '#92a4b5',
    roadCurb: '#7b8b9c',
    roadFill: '#cbd5e1',
    roadHighlight: '#e2e8f0',
    shallow: '#5fa89e',
    water: '#124673',
    rapids: '#246ba3',
  },
};
