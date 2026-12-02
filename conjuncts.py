"""Generates combinations of elements from three lists."""

import itertools

list1 = """
ക ഖ ഗ ഘ ങ
ച ഛ ജ ഝ ഞ
ട ഠ ഡ ഢ ണ
ത ഥ ദ ധ ന
പ ഫ ബ ഭ മ
യ ര ല വ
ശ ഷ സ ഹ
ള ഴ റ
ക്യ
ക്ക
ച്ച
ച്ഛ
ജ്ജ
ജ്ഞ
ഹ്മ
ഹ്ന
ക്ഷ
ക്ത
ഗ്ഗ
ഗ്മ
ഗ്ന
ഗ്ദ
ല്ല
ള്ള
മ്മ
മ്പ
ൻ്റ
ന്മ
ന്ന
ൻ്റ
ന്ത
ന്ഥ
ന്ദ
ന്ധ
ങ്ക
ങ്ങ
ണ്മ
ണ്ണ
ണ്ട
ണ്ഡ
ണ്ഢ
ഞ്ച
ഞ്ഛ
ഞ്ജ
ഞ്ഞ
പ്പ
ബ്ബ
റ്റ
സ്സ
സ്ഥ
ട്ട
ഡ്ഡ
ഡ്ഢ
ത്മ
ത്ന
ത്ഭ
ത്സ
ത്ത
ത്ഥ
ദ്ദ
ദ്ധ
വ്വ
യ്യ
ശ്ച
ശ്ഛ
ശ്ശ
""".strip().split()
list2 = ['', '്ര']
list3 = ['ു', 'ൂ']

combinations = list(itertools.product(list1, list2, list3))
joined_elements = ' '.join(''.join(combo) for combo in combinations)

print(joined_elements)
