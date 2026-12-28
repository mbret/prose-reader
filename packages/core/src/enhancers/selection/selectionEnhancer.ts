import {
  distinctUntilChanged,
  filter,
  fromEvent,
  map,
  merge,
  type Observable,
  scan,
  share,
  shareReplay,
  startWith,
  switchMap,
  takeUntil,
  tap,
  withLatestFrom,
} from "rxjs"
import type { SpineItem } from "../../spineItem/SpineItem.ts"
import { isDefined } from "../../utils/isDefined.ts"
import { extendReader } from "../extendReader.ts"
import type { EnhancerOutput, RootEnhancer } from "../types/enhancer.ts"
import { createOrderedRangeFromSelection } from "./selection.ts"
import { trackSpineItemSelection } from "./trackSpineItemSelection.ts"

type SelectionChange = {
  itemIndex: number
  type: "change"
  selection: Selection
}

type SelectionOver = {
  itemIndex: number
  type: "over"
  event: Event
  selection: Selection
}

type SelectionValue = SelectionChange | SelectionOver | undefined

export const selectionEnhancer =
  <InheritOptions, InheritOutput extends EnhancerOutput<RootEnhancer>>(
    next: (options: InheritOptions) => InheritOutput,
  ) =>
  (
    options: InheritOptions,
  ): InheritOutput & {
    selection: {
      selection$: Observable<SelectionValue>
      selectionStart$: Observable<boolean>
      selectionEnd$: Observable<void>
      selectionOver$: Observable<SelectionOver>
      lastSelectionOnPointerdown$: Observable<SelectionValue>
      getSelection: () => SelectionValue
      createOrderedRangeFromSelection: (params: {
        selection: {
          anchorNode?: Node | null
          anchorOffset?: number
          focusNode?: Node | null
          focusOffset?: number
        }
        spineItem: SpineItem
      }) => Range | undefined
    }
  } => {
    const reader = next(options)
    let lasSelection: SelectionValue

    const trackedSelection$ = merge(
      ...reader.spineItemsManager.items.map((spineItem) => {
        const itemIndex =
          reader.spineItemsManager.getSpineItemIndex(spineItem) ?? 0

        return trackSpineItemSelection(spineItem).pipe(
          map((entry) => ({
            itemIndex,
            itemSelection: entry && { ...entry, itemIndex },
          })),
        )
      }),
    ).pipe(
      scan((lastSelection: SelectionValue, { itemIndex, itemSelection }) => {
        const isLastSelectionInItem = lastSelection?.itemIndex === itemIndex

        return itemSelection || isLastSelectionInItem
          ? itemSelection
          : lastSelection
      }, undefined),
      startWith(undefined),
      distinctUntilChanged(),
      tap((value) => {
        lasSelection = value
      }),
      shareReplay({ refCount: true, bufferSize: 1 }),
    )

    const selection$ = trackedSelection$

    const selectionStart$ = trackedSelection$.pipe(
      map((selection) => !!selection),
      distinctUntilChanged(),
      filter((isSelecting) => isSelecting),
      share(),
    )

    const selectionEnd$ = selectionStart$.pipe(
      switchMap(() => selection$),
      distinctUntilChanged(),
      filter((selection) => !selection),
      share(),
    )

    const selectionOver$ = trackedSelection$.pipe(
      filter((selection) => selection?.type === "over"),
      share(),
    )

    const lastSelectionOnPointerdown$ = reader.context
      .watch(`rootElement`)
      .pipe(
        filter(isDefined),
        switchMap((container) => fromEvent(container, "pointerdown")),
        withLatestFrom(selection$),
        map(([, selection]) => selection),
        startWith(undefined),
        takeUntil(reader.$.destroy$),
        shareReplay({ refCount: true, bufferSize: 1 }),
      )

    merge(selection$, lastSelectionOnPointerdown$)
      .pipe(takeUntil(reader.$.destroy$))
      .subscribe()

    return extendReader(reader, {
      selection: {
        selection$,
        selectionStart$,
        selectionEnd$,
        selectionOver$,
        lastSelectionOnPointerdown$,
        getSelection: () => lasSelection,
        createOrderedRangeFromSelection,
      },
    })
  }
