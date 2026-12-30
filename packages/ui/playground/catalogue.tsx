import { counters } from './Counting';
import type { Collection } from './example';
import { cardExamples } from './Cards';
import { actions } from './Actions';
import { controls } from './Controls';
import { navigation } from './Navigation';
import { fields } from './Fields';
import { media } from './Media';
import { effects } from './Effects';
import { studies } from './Studies';

export const catalogue: Collection = {
  Counters: counters,
  ...cardExamples,
  ...actions,
  ...controls,
  ...navigation,
  ...fields,
  ...media,
  ...effects,
  ...studies,
};
