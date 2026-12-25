from pydantic import BaseModel, ConfigDict, Field, field_validator


class WidgetQuestionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(
        min_length=1,
        max_length=2000,
        description="Question asked through the embeddable StudyMate widget.",
    )

    @field_validator("question", mode="before")
    @classmethod
    def validate_question(cls, value: str) -> str:
        if isinstance(value, str):
            value = value.strip()

        return value
