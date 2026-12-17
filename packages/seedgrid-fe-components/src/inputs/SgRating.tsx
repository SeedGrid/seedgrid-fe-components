"use client";

import React from "react";
import { Controller } from "react-hook-form";
import type { ControllerFieldState, ControllerRenderProps, FieldValues } from "react-hook-form";
import { mergeRequiredRule, resolveFieldError, type RhfFieldProps } from "../rhf";
import { t, useComponentsI18n } from "../i18n";

export type SgRatingSize = "sm" | "md" | "lg" | "xl";

export interface SgRatingProps extends RhfFieldProps {
  /** Unique identifier */
  id?: string;
  /** Label text */
  label?: string;
  /** Current rating value */
  value?: number;
  /** Number of stars */
  stars?: number;
  /** Enable half stars */
  allowHalf?: boolean;
  /** Show cancel button */
  cancel?: boolean;
  /** Disabled state */
  enabled?: boolean;
  /** Read only mode */
  readOnly?: boolean;
  /** Size of the stars */
  size?: SgRatingSize;
  /** Custom class name */
  className?: string;
  /** Custom inline style */
  style?: React.CSSProperties;
  /** Custom icon for filled state */
  onIcon?: React.ReactNode;
  /** Custom icon for empty state */
  offIcon?: React.ReactNode;
  /** Custom icon for cancel button */
  cancelIcon?: React.ReactNode;
  /** Color for filled stars */
  color?: string;
  /** Color for empty stars */
  emptyColor?: string;
  /** Show tooltips with value */
  showTooltip?: boolean;
  /** Callback when value changes */
  onChange?: (value: number) => void;
  /** Callback when hovering over stars */
  onHover?: (value: number | null) => void;
  /** Required field */
  required?: boolean;
  /** Required message */
  requiredMessage?: string;
}

type SgRatingBaseProps = Omit<SgRatingProps, "name" | "control" | "register" | "rules">;

const STAR_SIZES: Record<SgRatingSize, number> = {
  sm: 16,
  md: 24,
  lg: 32,
  xl: 40
};

function StarIcon({ size, filled = false }: { size: number; filled?: boolean }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={filled ? 0 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

function CancelIcon({ size }: { size: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="m15 9-6 6" />
      <path d="m9 9 6 6" />
    </svg>
  );
}

function ErrorText(props: { message?: string }) {
  if (!props.message) return null;
  return <p className="text-xs text-red-600">{props.message}</p>;
}

function SgRatingBase(props: SgRatingBaseProps) {
  const i18n = useComponentsI18n();
  const {
    id,
    label,
    value = 0,
    stars = 5,
    allowHalf = false,
    cancel = true,
    enabled = true,
    readOnly = false,
    size = "md",
    className = "",
    style,
    onIcon,
    offIcon,
    cancelIcon,
    color = "hsl(var(--primary))",
    emptyColor = "hsl(var(--muted-foreground))",
    showTooltip = false,
    onChange,
    onHover,
    error,
    required = false,
    requiredMessage
  } = props;

  const [hoverValue, setHoverValue] = React.useState<number | null>(null);
  const [internalValue, setInternalValue] = React.useState<number>(value);
  const [internalError, setInternalError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setInternalValue(value);
  }, [value]);

  const commitValue = (newValue: number) => {
    setInternalValue(newValue);
    onChange?.(newValue);

    // Validation
    if (required && newValue === 0) {
      const message = requiredMessage ?? t(i18n, "components.rating.required");
      setInternalError(message);
    } else {
      setInternalError(null);
    }
  };

  const handleStarClick = (starIndex: number, isHalf: boolean) => {
    if (!enabled || readOnly) return;
    commitValue(allowHalf && isHalf ? starIndex + 0.5 : starIndex + 1);
  };

  const handleSliderKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!enabled || readOnly) return;
    const step = allowHalf ? 0.5 : 1;
    let next: number | null = null;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowUp":
        next = Math.min(stars, internalValue + step);
        break;
      case "ArrowLeft":
      case "ArrowDown":
        next = Math.max(0, internalValue - step);
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = stars;
        break;
      default:
        return;
    }
    event.preventDefault();
    if (next !== internalValue) commitValue(next);
  };

  const handleStarHover = (starIndex: number, isHalf: boolean) => {
    if (!enabled || readOnly) return;
    const newHoverValue = allowHalf && isHalf ? starIndex + 0.5 : starIndex + 1;
    setHoverValue(newHoverValue);
    onHover?.(newHoverValue);
  };

  const handleMouseLeave = () => {
    setHoverValue(null);
    onHover?.(null);
  };

  const handleCancel = () => {
    if (!enabled || readOnly) return;
    setInternalValue(0);
    onChange?.(0);

    if (required) {
      const message = requiredMessage ?? t(i18n, "components.rating.required");
      setInternalError(message);
    } else {
      setInternalError(null);
    }
  };

  const reactId = React.useId();
  const labelId = `${id ?? reactId}-label`;
  const displayValue = hoverValue ?? internalValue;
  const starSize = STAR_SIZES[size];
  const isInteractive = enabled && !readOnly;

  const getStarFillPercentage = (starIndex: number): number => {
    const starValue = starIndex + 1;
    if (displayValue >= starValue) return 100;
    if (displayValue > starIndex && displayValue < starValue) {
      return (displayValue - starIndex) * 100;
    }
    return 0;
  };

  return (
    <div className={`sg-rating ${className}`} style={style}>
      {label && (
        <label id={labelId} htmlFor={id} className="mb-2 block text-sm font-medium">
          {label}
          {required && <span className="ml-1 text-red-600">*</span>}
        </label>
      )}

      <div
        className="flex items-center gap-1"
        onMouseLeave={handleMouseLeave}
        style={{
          opacity: !enabled ? 0.5 : 1,
          cursor: isInteractive ? "pointer" : "default"
        }}
      >
        {cancel && (
          <button
            type="button"
            onClick={handleCancel}
            disabled={!enabled || readOnly}
            className="mr-1 transition-opacity hover:opacity-80"
            style={{
              color: emptyColor,
              cursor: isInteractive ? "pointer" : "default"
            }}
            title={t(i18n, "components.rating.cancel")}
          >
            {cancelIcon ?? <CancelIcon size={starSize} />}
          </button>
        )}

        <div
          id={id}
          role="slider"
          tabIndex={isInteractive ? 0 : undefined}
          aria-labelledby={label ? labelId : undefined}
          aria-valuemin={0}
          aria-valuemax={stars}
          aria-valuenow={internalValue}
          aria-valuetext={t(i18n, "components.rating.valueText", { value: internalValue, max: stars })}
          aria-readonly={readOnly || undefined}
          aria-disabled={!enabled || undefined}
          aria-required={required || undefined}
          aria-invalid={error ?? internalError ? true : undefined}
          onKeyDown={handleSliderKeyDown}
          className="flex items-center gap-1 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        >
        {Array.from({ length: stars }).map((_, index) => {
          const fillPercentage = getStarFillPercentage(index);
          const tooltipValue = showTooltip ? (hoverValue ?? internalValue) : null;

          return (
            <div
              key={index}
              className="relative inline-block"
              style={{ position: "relative" }}
            >
              {/* Tooltip */}
              {showTooltip && hoverValue !== null && Math.floor(hoverValue - 0.5) === index && (
                <div
                  className="absolute -top-8 left-1/2 -translate-x-1/2 rounded bg-black/80 px-2 py-1 text-xs text-white"
                  style={{ whiteSpace: "nowrap", zIndex: 10 }}
                >
                  {tooltipValue}
                </div>
              )}

              {/* Star container with two halves */}
              <div className="relative inline-flex" style={{ width: starSize, height: starSize }}>
                {/* Empty star background */}
                <div style={{ color: emptyColor, position: "absolute", top: 0, left: 0 }}>
                  {offIcon ?? <StarIcon size={starSize} filled={false} />}
                </div>

                {/* Filled star with clip-path */}
                <div
                  style={{
                    color: color,
                    position: "absolute",
                    top: 0,
                    left: 0,
                    clipPath: `inset(0 ${100 - fillPercentage}% 0 0)`,
                    transition: "clip-path 0.2s ease"
                  }}
                >
                  {onIcon ?? <StarIcon size={starSize} filled />}
                </div>

                {/* Clickable areas */}
                {allowHalf ? (
                  <>
                    {/* Left half */}
                    <div
                      style={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        width: "50%",
                        height: "100%",
                        cursor: isInteractive ? "pointer" : "default"
                      }}
                      onClick={() => handleStarClick(index, true)}
                      onMouseEnter={() => handleStarHover(index, true)}
                    />
                    {/* Right half */}
                    <div
                      style={{
                        position: "absolute",
                        top: 0,
                        right: 0,
                        width: "50%",
                        height: "100%",
                        cursor: isInteractive ? "pointer" : "default"
                      }}
                      onClick={() => handleStarClick(index, false)}
                      onMouseEnter={() => handleStarHover(index, false)}
                    />
                  </>
                ) : (
                  <div
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: "100%",
                      height: "100%",
                      cursor: isInteractive ? "pointer" : "default"
                    }}
                    onClick={() => handleStarClick(index, false)}
                    onMouseEnter={() => handleStarHover(index, false)}
                  />
                )}
              </div>
            </div>
          );
        })}
        </div>
      </div>

      <ErrorText message={error ?? internalError ?? undefined} />
    </div>
  );
}

export function SgRating(props: SgRatingProps) {
  const i18n = useComponentsI18n();
  const { control, name, register, rules, ...rest } = props;
  const resolvedRules = mergeRequiredRule(
    rules,
    rest.required,
    rest.requiredMessage ?? t(i18n, "components.rating.required")
  );

  if (name && register) {
    return <SgRatingBase {...rest} />;
  }

  if (control && name) {
    return (
      <Controller
        name={name}
        control={control}
        rules={resolvedRules}
        render={({
          field,
          fieldState
        }: {
          field: ControllerRenderProps<FieldValues, string>;
          fieldState: ControllerFieldState;
        }) => (
          <SgRatingBase
            {...rest}
            value={field.value ?? 0}
            onChange={(value) => {
              field.onChange(value);
              rest.onChange?.(value);
            }}
            error={resolveFieldError(rest.error, fieldState.error?.message)}
          />
        )}
      />
    );
  }

  return <SgRatingBase {...rest} />;
}
