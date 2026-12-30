// SPDX-License-Identifier: GPL-3.0-or-later
// Plate numbers are stable across the standalone studies and the rack.
export const numbers=Object.freeze(Object.fromEntries(
 'plaits braids elements clouds beads warps peaks grids branches edges stages frames streams yarns tides tides2 rings marbles blades ripples shelves blinds shades veils kinks links ears volts inflection'.split(' ').map((name,i)=>[name,i+1])
))
