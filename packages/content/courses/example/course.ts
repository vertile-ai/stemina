import { defineCourse } from '../../src/define';

export default defineCourse({
  "id": "example",
  "topics": [
    {
      "number": 1,
      "name": "Area of a rectangle",
      "dimensions": [
        {
          "slug": "sample-mathematics",
          "name": "Area of a rectangle",
          "concepts": [
            {
              "code": "DEMO1",
              "name": "Area of a rectangle"
            }
          ]
        }
      ]
    },
    {
      "number": 2,
      "name": "Steady travel",
      "dimensions": [
        {
          "slug": "sample-physics",
          "name": "Steady travel",
          "concepts": [
            {
              "code": "DEMO2",
              "name": "Steady travel"
            }
          ]
        }
      ]
    },
    {
      "number": 3,
      "name": "Counting particles",
      "dimensions": [
        {
          "slug": "sample-chemistry",
          "name": "Counting particles",
          "concepts": [
            {
              "code": "DEMO3",
              "name": "Counting particles"
            }
          ]
        }
      ]
    },
    {
      "number": 4,
      "name": "Counting cells",
      "dimensions": [
        {
          "slug": "sample-biology",
          "name": "Counting cells",
          "concepts": [
            {
              "code": "DEMO4",
              "name": "Counting cells"
            }
          ]
        }
      ]
    }
  ]
});
