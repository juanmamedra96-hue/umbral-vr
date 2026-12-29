// ─────────────────────────────────────────────────────────────
//  NIVELES
//  Cada sala es una lista de cajas: [x0,y0,z0, x1,y1,z1, material]
//    'piedra' = clara, acepta portales     'metal' = oscuro, no los acepta
//    'luz'    = tira luminosa (decoración, no frena portales ni jugador)
//  Medidas en metros. El jugador arranca mirando hacia -z.
//  Regla: para que entre un portal, la cara tiene que medir al menos 1,5 x 2,3.
// ─────────────────────────────────────────────────────────────
window.NIVELES = [
  {
    nombre: 'Primer umbral',
    pista: ['Un portal acá, otro allá enfrente.', 'Entrás por uno y salís por el otro.'],
    inicio: [0, 0, 3], meta: [0, 0, -12.2],
    cartel: [2.5, 1.9, -0.4, -0.45],
    cubos: [], botones: [],
    cajas: [
      [-4, -0.5, -1, 4, 0, 5, 'metal'], [-4, -0.5, -15, 4, 0, -9, 'metal'],
      [-4.5, 0, -1, -4, 5, 5, 'piedra'], [-4.5, -6, -9, -4, 5, -1, 'metal'], [-4.5, 0, -15, -4, 5, -9, 'metal'],
      [4, -6, -15, 4.5, 5, 5, 'metal'],
      [-4.5, 0, -15.5, 4.5, 5, -15, 'piedra'], [-4.5, 0, 5, 4.5, 5, 5.5, 'metal'],
      [-4, 5, -5.4, 4, 5.4, -4.6, 'metal'], [-4, 4.92, -5.1, 4, 5, -4.9, 'luz']
    ]
  },
  {
    nombre: 'Arriba',
    pista: ['Ningún salto llega a esa cornisa.', 'Pero la pared de arriba es clara.'],
    inicio: [0, 0, 3.6], meta: [0, 4, -7.6],
    cartel: [2.5, 1.9, -1, -0.45],
    cubos: [], botones: [],
    cajas: [
      [-4, -0.5, -6, 4, 0, 5, 'metal'], [-4, 0, -10, 4, 4, -6, 'metal'],
      [-4.5, 0, -4, -4, 5, 5, 'piedra'], [-4.5, 0, -10, -4, 8, -4, 'metal'], [-4.5, 5, -4, -4, 8, 5, 'metal'],
      [4, 0, -10, 4.5, 8, 5, 'metal'],
      [-4.5, 4, -10.5, 4.5, 8.5, -10, 'piedra'], [-4.5, 0, 5, 4.5, 8, 5.5, 'metal'],
      [-4, 3.8, -6, 4, 3.88, -5.97, 'luz']
    ]
  },
  {
    nombre: 'Peso propio',
    pista: ['El faro se enciende con el botón.', 'Alguien tiene que quedarse pisándolo.'],
    inicio: [0, 0, 3.4], meta: [3.2, 0, 0],
    cartel: [-1.4, 2.3, -5.6, 0.1],
    cubos: [[3.4, 3.2, -6.6]], botones: [[-2.6, 0, -4]],
    cajas: [
      [-5, -0.5, -9, 5, 0, 5, 'metal'], [1.5, 0, -9, 5, 3.2, -5, 'metal'],
      [-5.5, 0, -3, -5, 5, 5, 'piedra'], [-5.5, 0, -9, -5, 7, -3, 'metal'], [-5.5, 5, -3, -5, 7, 5, 'metal'],
      [5, 0, -9, 5.5, 7, 5, 'metal'],
      [-5.5, 0, -9.5, 1.5, 7.2, -9, 'metal'], [1.5, 3.2, -9.5, 5.5, 7.2, -9, 'piedra'],
      [-5.5, 0, 5, 5.5, 7, 5.5, 'metal'], [1.5, 3.02, -5, 5, 3.1, -4.97, 'luz']
    ]
  },
  {
    nombre: 'La caída',
    pista: ['La velocidad con la que entrás', 'es la velocidad con la que salís.', 'Mirá abajo. Después, mirá atrás.'],
    inicio: [0, 0, 1.5], meta: [0, -2, -10.4],
    cartel: [2.6, 1.7, -1.6, -0.5],
    cubos: [], botones: [],
    cajas: [
      [-3.5, -8, 0, 3.5, 0, 2.5, 'metal'], [-3.5, -8.5, -6, 3.5, -8, 0, 'piedra'],
      [-3.5, -8, -13, 3.5, -2, -6, 'metal'],
      [-4, -0, 2.5, 4, 7, 3, 'piedra'],
      [-4, -8.5, -13, -3.5, 7, 3, 'metal'], [3.5, -8.5, -13, 4, 7, 3, 'metal'],
      [-4, -2, -13.5, 4, 7, -13, 'metal'],
      [-3.5, -2.2, -6, 3.5, -2.12, -5.97, 'luz'], [-3.5, -0.2, -0.03, 3.5, -0.12, 0, 'luz']
    ]
  },
  {
    nombre: 'Dos pesos',
    pista: ['Dos botones, dos cubos.', 'El faro te espera en la cornisa.'],
    inicio: [0, 0, 3.4], meta: [-2.9, 3.5, -8.2],
    cartel: [0, 2.4, -3.6, 0],
    cubos: [[-5, 3.5, -8.2], [4, 0, -8.4]], botones: [[-2.4, 0, -1], [2.4, 0, -1]],
    cajas: [
      [-6, -0.5, -4, 6, 0, 5, 'metal'], [2, -0.5, -11, 6, 0, -7, 'metal'], [-6, -0.5, -11, -2, 3.5, -7, 'metal'],
      [-6.5, 0, -4, -6, 5, 5, 'piedra'], [-6.5, -6, -11, -6, 8, -4, 'metal'], [-6.5, 5, -4, -6, 8, 5, 'metal'],
      [6, -6, -11, 6.5, 8, 5, 'metal'],
      [-6.5, 3.5, -11.5, -2, 8.5, -11, 'piedra'], [-2, -6, -11.5, 2, 8.5, -11, 'metal'], [2, 0, -11.5, 6.5, 8.5, -11, 'piedra'],
      [-6.5, 0, 5, 6.5, 8, 5.5, 'metal'], [-6, 3.32, -7, -2, 3.4, -6.97, 'luz'], [2, -0.2, -7, 6, -0.12, -6.97, 'luz']
    ]
  }
];
