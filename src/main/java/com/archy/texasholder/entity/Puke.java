package com.archy.texasholder.entity;

public class Puke
{
	private String tag; // Card suit image code (hearts, spades, clubs, diamonds)
	private int num; // Card face value

	public Puke(String tag, int num)
	{
		this.num = num;
		this.tag = tag;
	}

	public int getNum()
	{
		return num;
	}

	public void setNum(int num)
	{
		this.num = num;
	}

	public void setTag(String tag)
	{
		this.tag = tag;
	}

	public String getTag()
	{
		return tag;
	}
	
	public String toString()
	{
		return " tag: " + this.tag +" num: " + this.num;
	}
	
	
}