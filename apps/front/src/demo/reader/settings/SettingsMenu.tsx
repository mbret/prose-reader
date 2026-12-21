import { Heading, HStack, Stack } from "@chakra-ui/react"
import { useReader } from "@prose-reader/react-reader"
import type React from "react"
import { useState } from "react"
import { NavigationSettings } from "../../common/NavigationSettings"
import { OtherSettings } from "../../common/OtherSettings"
import { Field } from "../../components/ui/field"
import { Radio, RadioGroup } from "../../components/ui/radio"
import { Slider } from "../../components/ui/slider"
import { useReaderSettings } from "./useReaderSettings"
import type { LocalSettings } from "./useSettings"

const SectionHeading = ({ children }: { children: React.ReactNode }) => {
  return (
    <Heading size="lg" mt={2}>
      {children}
    </Heading>
  )
}

const PAGE_MARGIN_SLIDERS = [
  { name: "pageMarginTop", label: "Top" },
  { name: "pageMarginRight", label: "Right" },
  { name: "pageMarginBottom", label: "Bottom" },
  { name: "pageMarginLeft", label: "Left" },
] as const

/**
 * The margin of one side of the page. The reader lays out again only once the
 * slider is released, so the slider shows the dragged value until then.
 */
const PageMarginSlider = ({
  name,
  label,
}: {
  name: (typeof PAGE_MARGIN_SLIDERS)[number]["name"]
  label: string
}) => {
  const reader = useReader()
  const readerSettings = useReaderSettings()
  const [draggedValue, setDraggedValue] = useState<number | undefined>()

  return (
    <Slider
      width="100%"
      maxWidth="300px"
      label={label}
      showValue
      value={[draggedValue ?? readerSettings?.[name] ?? 0]}
      max={60}
      min={0}
      step={4}
      marks={[
        { value: 0, label: `0px` },
        { value: 30, label: `30px` },
        { value: 60, label: `60px` },
      ]}
      onValueChange={(e) => {
        setDraggedValue(e.value[0] ?? 0)
      }}
      onValueChangeEnd={(e) => {
        reader?.settings.update({ [name]: e.value[0] ?? 0 })
        setDraggedValue(undefined)
      }}
    />
  )
}

export const SettingsMenu = ({
  open,
  localSettings,
  setLocalSettings,
}: {
  open: boolean
  setLocalSettings: React.Dispatch<React.SetStateAction<LocalSettings>>
  localSettings: LocalSettings
}) => {
  const reader = useReader()
  const readerSettings = useReaderSettings()

  if (!open || !reader) return null

  return (
    <Stack
      padding={4}
      style={{
        overflow: "auto",
      }}
      gap={4}
    >
      <Field label="Line height" helperText="Change the space between lines">
        <RadioGroup
          defaultValue="publisher"
          onValueChange={(e) => {
            reader.settings.update({
              lineHeight:
                e.value === `publisher`
                  ? `publisher`
                  : Number.parseInt(e.value ?? `1`, 10),
            })
          }}
          value={readerSettings?.lineHeight.toString()}
        >
          <HStack gap="24px">
            <Radio value="1">small</Radio>
            <Radio value="publisher">default (publisher)</Radio>
            <Radio value="2">big</Radio>
          </HStack>
        </RadioGroup>
      </Field>
      <Field
        label="Font weight"
        helperText="Change the weight of the text in the entire book (if supported by current font)"
      >
        <RadioGroup
          defaultValue="publisher"
          onValueChange={(e) => {
            reader.settings.update({
              fontWeight:
                e.value === `publisher`
                  ? `publisher`
                  : (Number.parseInt(e.value ?? "100", 10) as 100),
            })
          }}
          value={readerSettings?.fontWeight.toString()}
        >
          <HStack gap="24px">
            <Radio value="100">small</Radio>
            <Radio value="publisher">default (publisher)</Radio>
            <Radio value="900">big</Radio>
          </HStack>
        </RadioGroup>
      </Field>
      <Field label="Page margins" helperText="Reflowable pages only">
        <Stack gap={4} width="100%">
          {PAGE_MARGIN_SLIDERS.map(({ name, label }) => (
            <PageMarginSlider key={name} name={name} label={label} />
          ))}
        </Stack>
      </Field>
      <Field
        label="Text width"
        helperText="The widest the text gets: a wider page centers it between larger margins"
      >
        <RadioGroup
          onValueChange={(e) => {
            reader.settings.update({
              pageMaxTextWidth:
                e.value === `none`
                  ? false
                  : Number.parseInt(e.value ?? `520`, 10),
            })
          }}
          value={
            readerSettings?.pageMaxTextWidth === false
              ? `none`
              : readerSettings?.pageMaxTextWidth.toString()
          }
        >
          <HStack gap="24px">
            <Radio value="520">520px (default)</Radio>
            <Radio value="720">720px</Radio>
            <Radio value="none">none</Radio>
          </HStack>
        </RadioGroup>
      </Field>
      <SectionHeading>Navigation</SectionHeading>
      <NavigationSettings
        localSettings={localSettings}
        setLocalSettings={setLocalSettings}
      />
      <SectionHeading>More</SectionHeading>
      <OtherSettings />
    </Stack>
  )
}
