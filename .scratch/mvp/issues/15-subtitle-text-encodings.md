# Subtitle text encodings in the MVP

Type: grilling
Status: open

## Question

Which text encodings does the MVP accept for SRT files, and how is the encoding chosen before parsing (decoding bytes is its own step per [Architecture seams for requirements beyond the MVP](09-architecture-seams.md)): BOM, a UTF-8 validity check, a detector library, a manual choice in the UI, a remembered choice? What happens when decoding fails or the result looks wrong?
