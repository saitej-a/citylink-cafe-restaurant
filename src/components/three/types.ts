import type * as THREE from 'three';

export interface CafePBRMaterials {
  /** Matte speckled stoneware ceramic exterior (cup outer body, saucer outer underside/rim) */
  stonewareExterior: THREE.MeshStandardMaterial;
  /** Glossy clearcoat interior glaze for cup bowl & saucer well */
  stonewareGlaze: THREE.MeshPhysicalMaterial;
  /** Porous travertine limestone architectural pedestal plinth */
  travertine: THREE.MeshStandardMaterial;
  /** Brushed aged brass for demitasse spoon & pendant fixtures */
  agedBrass: THREE.MeshStandardMaterial;
  /** Rich hazelnut-to-caramel tiger-striped espresso crema meniscus */
  espressoCrema: THREE.MeshPhysicalMaterial;
  /** Dark roasted coffee bean hull material */
  roastedBean: THREE.MeshStandardMaterial;
}

export interface HospitalityPBRMaterials extends CafePBRMaterials {
  /** Clear physical glassware with subtle micro-condensation bump map */
  condensationGlass: THREE.MeshPhysicalMaterial;
  /** Swirled caramel-and-espresso iced coffee liquid */
  icedLatteLiquid: THREE.MeshPhysicalMaterial;
  /** Frosted translucent ice cube material */
  iceCube: THREE.MeshPhysicalMaterial;
  /** Rich dark chocolate ganache & baked pastry surface */
  pastryGanache: THREE.MeshPhysicalMaterial;
  /** Warm herb-infused pasta & toasted bread surface */
  pastaRigatoni: THREE.MeshStandardMaterial;
  /** Fresh basil / botanical garnish material */
  botanicalLeaf: THREE.MeshStandardMaterial;
  /** Warm glowing tungsten pendant filament */
  warmFilamentGlow: THREE.MeshStandardMaterial;
}

export interface CafeHeroMetrics {
  /** Exact Y coordinate (in meters, local to assembly) of the espresso crema surface where steam originates */
  steamOriginY: number;
  /** Radius of the espresso crema surface */
  cremaRadius: number;
  /** Overall assembly top Y for camera framing */
  assemblyHeight: number;
}

/**
 * Exact metric dimensions shared between CAD geometry sculptor and steam/camera look-dev.
 * Total assembly rests cleanly on y = 0.
 */
export const CAFE_SCULPTURE_METRICS: CafeHeroMetrics = {
  steamOriginY: 0.098,
  cremaRadius: 0.0285,
  assemblyHeight: 0.115,
};
