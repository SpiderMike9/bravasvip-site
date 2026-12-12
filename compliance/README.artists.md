# Artist media approval

Artist flyers and portraits are likenesses. Before one is public:
1. Put the file in `assets/artists/` (original kept; optimized WebP plus a landscape thumbnail are generated).
2. Add it to `compliance/image-review.json` after a person has looked at it.
3. Management approves the likeness. Only then set `media.approval` to `approved` in `assets/artists/artists.json` and the image status to `approved`.

The scan fails if an artist is marked approved while its image is not.
