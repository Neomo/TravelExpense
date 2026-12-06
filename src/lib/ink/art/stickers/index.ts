
import type { StickerDef } from '@/src/lib/ink/art/types'
import { statusPointers } from '@/src/lib/ink/art/stickers/status-pointers'
import { spaceWeather } from '@/src/lib/ink/art/stickers/space-weather'
import { foodDrink } from '@/src/lib/ink/art/stickers/food-drink'
import { officeDesk } from '@/src/lib/ink/art/stickers/office-desk'
import { natureAnimals } from '@/src/lib/ink/art/stickers/nature-animals'
import { facesCelebrate } from '@/src/lib/ink/art/stickers/faces-celebrate'
import { badgesStamps } from '@/src/lib/ink/art/stickers/badges-stamps'

export const stickerBatches = { statusPointers, spaceWeather, foodDrink, officeDesk, natureAnimals, facesCelebrate, badgesStamps } as const
export const stickers = { ...statusPointers, ...spaceWeather, ...foodDrink, ...officeDesk, ...natureAnimals, ...facesCelebrate, ...badgesStamps } satisfies Record<string, StickerDef>
export type StickerName = keyof typeof stickers
