import { Heading, HStack, Stack } from "@chakra-ui/react"
import { useReader } from "@prose-reader/react-reader"
import type React from "react"
import { useEffect, useState } from "react"
import {
  IoMdArrowDown,
  IoMdArrowRoundBack,
  IoMdArrowRoundForward,
  IoMdArrowUp,
} from "react-icons/io"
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
  const [verticalMarginSliderValue, setVerticalMarginSliderValue] = useState(0)
  const [horizontalMarginSliderValue, setHorizontalMarginSliderValue] =
    useState(0)

  useEffect(() => {
    if (readerSettings?.pageVerticalMargin !== undefined) {
      setVerticalMarginSliderValue((old) =>
        old !== readerSettings.pageVerticalMargin
          ? readerSettings.pageVerticalMargin
          : old,
      )
    }
  }, [readerSettings?.pageVerticalMargin])

  useEffect(() => {
    if (readerSettings?.pageHorizontalMargin !== undefined) {
      setHorizontalMarginSliderValue((old) =>
        old !== readerSettings.pageHorizontalMargin
          ? readerSettings.pageHorizontalMargin
          : old,
      )
    }
  }, [readerSettings?.pageHorizontalMargin])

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
      <Field label="Margins">
        <Stack
          direction="row"
          gap={4}
          alignItems="center"
          width="100%"
          maxWidth="300px"
        >
          <Stack gap={0}>
            <IoMdArrowDown />
            <IoMdArrowUp />
          </Stack>
          <Slider
            flex={1}
            value={[verticalMarginSliderValue]}
            max={60}
            min={0}
            step={4}
            marks={[
              { value: 0, label: `0px` },
              { value: 30, label: `30px` },
              {
                value: 60,
                label: `60px`,
              },
            ]}
            onValueChange={(e) => {
              const value = e.value[0] ?? 0

              setVerticalMarginSliderValue(value)
            }}
            onValueChangeEnd={() => {
              reader.settings.update({
                pageVerticalMargin: verticalMarginSliderValue,
              })
            }}
          />
        </Stack>
        <Stack
          direction="row"
          gap={4}
          alignItems="center"
          width="100%"
          maxWidth="300px"
        >
          <Stack gap={0}>
            <IoMdArrowRoundForward />
            <IoMdArrowRoundBack />
          </Stack>
          <Slider
            style={{
              width: `auto`,
              flex: 1,
            }}
            value={[horizontalMarginSliderValue]}
            max={60}
            min={0}
            step={4}
            marks={[
              { value: 0, label: `0px` },
              { value: 30, label: `30px` },
              {
                value: 60,
                label: `60px`,
              },
            ]}
            onValueChange={(e) => {
              const value = e.value[0] ?? 0

              setHorizontalMarginSliderValue(value)
            }}
            onValueChangeEnd={() => {
              reader.settings.update({
                pageHorizontalMargin: horizontalMarginSliderValue,
              })
            }}
          />
        </Stack>
      </Field>
      <Field
        label="Text width"
        helperText="The widest the text gets: wider pages center it between larger margins"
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
