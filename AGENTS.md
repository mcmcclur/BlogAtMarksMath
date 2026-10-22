# AGENTS.md

This Git repo is a Quarto project for my personal blog hosted at  
https://blog.marksmath.org/


## Posts

Most of the work is done in the ./posts/ folder. 

### Code structure 

I prefer a structure that separates the code and prose enough to allow me to focus on one without being distracted by the other. Thus, mosts posts should contain 

- A components subfolder should generally contain Javascript code to generate the components that we see in a webpage.
- A _process folder should typically contain raw data and python code to transform that raw data into smaller, tidy data fit for consumption by the Javascript.
- The data that's consumed by the Javascript should go in a data folder.
