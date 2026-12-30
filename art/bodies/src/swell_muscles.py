"""Surface muscles: app muscle group, piece number in John's and Jane's reference, how strongly its belly takes the change in length,
and the line it pulls along: points as (bone, place). Places: p0/p1 = the piece's proximal/distal end, or (joint, dx, dy, dz)."""
def at(j, x=0., y=0., z=0.): return (j, x, y, z)
def mid(a, b, x=0., y=0., z=0.): return ('mid', a, b, x, y, z)
ELB = lambda dz: ('uarmTL|foreL', at('foreL', z=dz))
KNEE = lambda dy, dz: ('thighTL|shinL', at('shinL', y=dy, z=dz))
M = [
 # name            group        m    f   gain  path
 ('pec_clav',     'Chest',      107, 318, 0.6, [('clavL','p0'), ('uarmTL','p1')]),
 ('pec_stern',    'Chest',      108, 319, 0.6, [('chest','p0'), ('uarmTL','p1')]),
 ('pec_abd',      'Chest',      109, 320, 0.6, [('chest','p0'), ('uarmTL','p1')]),
 ('deltoid',      'Shoulders',  131, 342, 0.9, [('clavL','p0'), ('uarmTL', at('uarmL', x=.045, y=-.015)), ('uarmTL','p1')]),
 ('trapezius',    'Traps',      100, 311, 0.5, [('chest','p0'), ('scapL','p1')]),
 ('lat',          'Lats',       101, 312, 0.5, [('spine1','p0'), ('uarmTL','p1')]),
 ('infraspinatus','Upper back', 137, 348, 0.6, [('scapL','p0'), ('uarmTL','p1')]),
 ('teres_min',    'Upper back', 133, 344, 0.6, [('scapL','p0'), ('uarmTL','p1')]),
 ('teres_maj',    'Lats',       135, 346, 0.6, [('scapL','p0'), ('uarmTL','p1')]),
 ('biceps',       'Biceps',     139, 350, 1.3, [('scapL','p0'), ('uarmTL', mid('uarmL','foreL', z=.035)), ('foreL', mid('foreL','handL', z=.012, x=0.) )]),
 ('brachialis',   'Biceps',     141, 352, 1.2, [('uarmTL','p0'), ELB(.035), ('foreL','p1')]),
 ('tri_lat',      'Triceps',    145, 357, 1.2, [('uarmTL','p0'), ELB(-.028), ('foreL', at('foreL', y=.015, z=-.022))]),
 ('tri_long',     'Triceps',    146, 358, 1.0, [('scapL','p0'), ('uarmTL', mid('uarmL','foreL', z=-.03)), ELB(-.028), ('foreL', at('foreL', y=.015, z=-.022))]),
 ('tri_med',      'Triceps',    147, 356, 1.2, [('uarmTL','p0'), ELB(-.028), ('foreL', at('foreL', y=.015, z=-.022))]),
 *[('fore%d' % i, 'Forearms', i, j, 1.1, [('uarmTL', at('foreL')), ('foreTL','p1'), ('handL', at('handL'))]) for i, j in
   ((149,360),(151,362),(153,364),(155,366),(157,368),(159,370),(161,372),(163,374),(165,376),(169,380),(171,382))],
 ('glut_med',     'Glutes',     185, 396, 1.0, [('hips','p0'), ('thighL','p1')]),
 ('glut_max',     'Glutes',     187, 398, 0.9, [('hips','p0'), ('hips', at('thighL', z=-.085, y=.01)), ('thighTL','p1')]),
 ('rectus_fem',   'Quads',      191, 402, 1.1, [('hips','p0'), ('thighTL', at('shinL', y=.09, z=.05)), KNEE(.01,.05), ('shinL', at('shinL', y=-.07, z=.03))]),
 ('vastus_med',   'Quads',      193, 404, 1.2, [('thighTL','p0'), KNEE(.01,.048), ('shinL', at('shinL', y=-.07, z=.03))]),
 ('vastus_lat',   'Quads',      195, 406, 1.2, [('thighTL','p0'), KNEE(.01,.048), ('shinL', at('shinL', y=-.07, z=.03))]),
 ('biceps_fem',   'Hamstrings', 197, 408, 1.1, [('hips','p0'), ('thighTL', mid('thighL','shinL', z=-.05)), KNEE(0,-.04), ('shinL', at('shinL', y=-.05, z=-.02))]),
 ('semimem',      'Hamstrings', 199, 410, 1.1, [('hips','p0'), ('thighTL', mid('thighL','shinL', z=-.05)), KNEE(0,-.04), ('shinL', at('shinL', y=-.05, z=-.02))]),
 ('semiten',      'Hamstrings', 201, 412, 1.1, [('hips','p0'), ('thighTL', mid('thighL','shinL', z=-.05)), KNEE(0,-.04), ('shinL', at('shinL', y=-.05, z=-.02))]),
 ('add_magnus',   'Adductors',  203, 414, 0.9, [('hips','p0'), ('thighTL','p1')]),
 ('pectineus',    'Adductors',  205, 416, 0.8, [('hips','p0'), ('thighL','p1')]),
 ('add_brevis',   'Adductors',  207, 418, 0.8, [('hips','p0'), ('thighL','p1')]),
 ('add_longus',   'Adductors',  209, 420, 0.9, [('hips','p0'), ('thighTL','p1')]),
 ('sartorius',    'Quads',      211, 422, 0.7, [('hips','p0'), ('thighTL','p1'), ('shinL', at('shinL', y=-.06))]),
 ('gracilis',     'Adductors',  213, 424, 0.8, [('hips','p0'), ('thighTL','p1'), ('shinL', at('shinL', y=-.06, z=-.01))]),
 ('gastrocnemius','Calves',     225, 436, 1.6, [('thighTL', at('shinL', y=.02, z=-.035)), KNEE(-.02,-.048), ('shinL', mid('shinL','footL', z=-.055)), ('footL', at('footL', y=-.02, z=-.055))]),
 ('soleus',       'Calves',     223, 434, 1.4, [('shinL','p0'), ('shinL', mid('shinL','footL', z=-.045)), ('footL', at('footL', y=-.02, z=-.055))]),
 ('tib_ant',      'Calves',     215, 426, 1.0, [('shinL','p0'), ('shinL', at('footL', y=.06, z=.035)), ('footL','p1')]),
 ('toe_ext',      'Calves',     217, 428, 1.0, [('shinL','p0'), ('shinL', at('footL', y=.06, z=.035)), ('footL', at('footL', z=.06))]),
 ('fib_long',     'Calves',     219, 430, 1.0, [('shinL','p0'), ('shinL', at('footL', y=.04, z=-.025)), ('footL', at('footL', y=-.03))]),
 ('fib_brev',     'Calves',     221, 432, 1.0, [('shinL','p0'), ('shinL', at('footL', y=.04, z=-.025)), ('footL', at('footL', y=-.03))]),
 ('rectus_abd',   'Core',       110, 321, 0.6, [('chest','p0'), ('hips','p1')]),
 ('ext_oblique',  'Core',       111, 322, 0.5, [('chest','p0'), ('hips','p1')]),
 ('erector',      'Lower back', 102, 314, 0.5, [('chest','p0'), ('hips','p1')]),
 *[('serratus%d' % i, 'Core', i, j, 0.4, [('chest','p0'), ('scapL','p1')]) for i, j in ((125,336),(126,337),(127,338),(128,339),(129,340))],
]

# the gastrocnemius is two heads in one piece: split, since only the lateral one is reported to thicken
i = [m[0] for m in M].index('gastrocnemius'); g = M[i]
M[i:i+1] = [('gastroc_lat',) + g[1:], ('gastroc_med',) + g[1:]]
# thickness gained at full effort with the joint held still (rest to maximum contraction, ultrasound).
# Muscles not listed have no usable figure: they get the volume-preserving amount for a belly giving 14% of its length to its tendon (+7.8%)
ACT = dict(soleus=0.42, gastroc_lat=0.41, gastroc_med=0.0, vastus_med=0.185, rectus_fem=0.10)
