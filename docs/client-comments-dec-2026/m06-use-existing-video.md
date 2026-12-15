# M6: Use an existing video

- [x] **Custom length** (1). A Custom chip takes any whole length from 5 s to 3 min; under the length: "About N credits · you have M", red with Top up when short (15 Dec).
- [x] **Project title** (1). A Title field at the top of the form, suggested from the idea (15 Dec).
- [x] **More than one asset** (2). Several people and several places. Example: an estate agent with many photos of one house; we stitch them into a video in the style of the reference. Done 15 Dec: "Add a place" and "Add a person" under Assets, in order with move up and remove (up to 12 pictures). Each picture starts its own clip, at least 5 s each; if the length is too short the form offers the shortest that fits. The cost line counts the clips. Two people in one shot is not possible (a clip starts from one picture). Not tested with a real generation.
- [x] **Video as a place asset** (3). Today "home is a video, only pictures can be used". Allow uploaded videos of a property to be used. Done 15 Dec: a saved place video plays as it is, all of it, in its place among the pictures: a long video is cut into pieces of up to 15 s that play one after another (up to the 3-minute video limit). It costs nothing; only AI clips are paid for. Videos under 3 s, or that cannot be read, are left out with a note. With only videos and no pictures, one 5 s AI clip closes the video. Words planned for the video go to the AI clips, not over the footage. Not tested with a real project or generation.

Notes
- Longer videos and video inputs may hit Render's free plan limits for ffmpeg work. Check before building.
